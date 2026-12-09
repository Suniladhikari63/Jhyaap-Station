import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CreditCard,
  MapPin,
  Minus,
  Navigation,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useCustomerStore } from '@/store/customerStore';
import { useOrdersStore } from '@/store/ordersStore';
import { useAuthStore } from '@/store/authStore';
import { useAppStore } from '@/store/appStore';
import { useThemeStore } from '@/store/themeStore';
import { useCatalogStore } from '@/store/catalogStore';
import { useLoyaltyStore, POINTS_PER_100_RS } from '@/store/loyaltyStore';
import { getDeliveryQuote, getPaymentQrCodes, uploadPaymentScreenshot } from '@/lib/backendAPI';
import { parseCoordinatesFromUrl, getCurrentGPSLocation, generateOSMUrl } from '@/lib/locationUtils';
import LocationMapModal from '@/components/LocationMapModal';
import { BACKEND_API_URL as API_BASE } from '@/lib/backendBaseUrl';

const paymentMethods = [
  { id: 'cod', label: 'Cash on delivery', detail: 'Pay the delivery fee online; pay the remaining balance to the rider' },
  { id: 'esewa', label: 'eSewa', detail: 'Pay securely using your eSewa app' },
  { id: 'khalti', label: 'Khalti', detail: 'Pay securely using your Khalti app' },
  { id: 'fonepay', label: 'Phone Pay', detail: 'Pay with the store Fonepay QR' },
];
const walletMethods = paymentMethods.filter((method) => method.id !== 'cod');
const initialAddress = { label: 'Home', area: '', street: '', landmark: '', locationUrl: '', lat: null, lng: null };

function imageUrl(path) {
  if (typeof path !== 'string' || !path) return '';
  return path.startsWith('http') ? path : `${API_BASE}${path}`;
}

function isValidContactNumber(value) {
  const phone = String(value || '').trim();
  if (!/^\+?[\d\s().-]+$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function CheckoutEmptyState({ message, actionLabel, onAction }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 text-center">
      <p className="text-lg text-night-300">{message}</p>
      <button onClick={onAction} className="btn-primary mt-6">{actionLabel}</button>
    </div>
  );
}

function StepIndicator({ currentStep, isLight }) {
  const steps = [
    { id: 'cart', label: 'Cart' },
    { id: 'address', label: 'Address' },
    { id: 'points', label: 'Points' },
    { id: 'payment', label: 'Payment' },
    { id: 'upload', label: 'Upload Proof' },
    { id: 'review', label: 'Review' },
    { id: 'success', label: 'Confirm' },
  ];
  const activeIndex = currentStep === 'address' ? 1
    : currentStep === 'points' ? 2
      : currentStep === 'payment' ? 3
        : currentStep === 'upload' ? 4
          : currentStep === 'review' ? 5
            : currentStep === 'success' ? 6 : 0;
  return (
    <ol aria-label="Checkout progress" className="mx-auto mt-6 flex max-w-5xl items-start">
      {steps.map((step, index) => (
        <li key={step.id} className="flex min-w-0 flex-1 items-center">
          <div className="flex min-w-0 flex-col items-center gap-1.5 sm:flex-row sm:gap-2">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold sm:h-8 sm:w-8 sm:text-xs ${
              index <= activeIndex
                ? 'bg-[#C9A84C] text-black'
                : isLight ? 'bg-gray-200 text-gray-500' : 'bg-white/10 text-gray-400'
            }`}>
              {index < activeIndex ? <Check size={14} /> : index + 1}
            </span>
            <span className={`truncate text-center text-[9px] font-semibold sm:text-left sm:text-xs ${
              index <= activeIndex ? (isLight ? 'text-gray-900' : 'text-white') : 'text-gray-500'
            }`}>{step.label}</span>
          </div>
          {index < steps.length - 1 && <span className={`mx-1.5 mt-3 h-px min-w-2 flex-1 sm:mx-3 ${index < activeIndex ? 'bg-[#C9A84C]' : 'bg-gray-500/30'}`} />}
        </li>
      ))}
    </ol>
  );
}

export default function CheckoutPage() {
  const {
    items,
    getTotalPrice,
    getCouponDiscount,
    clearCart,
    couponCode,
    removeCoupon,
    applyCoupon,
    updateQuantity,
    removeItem,
  } = useCartStore();
  const { addresses, addAddress, updateAddress, deleteAddress } = useCustomerStore();
  const { createOrder } = useOrdersStore();
  const { user } = useAuthStore();
  const { setPage } = useAppStore();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const checkoutSettings = useCatalogStore((state) => state.pageBuilder?.checkout || {});
  const { getPoints } = useLoyaltyStore();

  const [checkoutStep, setCheckoutStep] = useState('cart');
  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState(addresses[0]?.id || null);
  const [showAddForm, setShowAddForm] = useState(addresses.length === 0);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [newAddress, setNewAddress] = useState(initialAddress);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [deliveryFeePaymentMethod, setDeliveryFeePaymentMethod] = useState('esewa');
  const [mobileNumber, setMobileNumber] = useState(user?.phone || user?.phone_number || '');
  const [alternativeNumber, setAlternativeNumber] = useState('');
  const [paymentQrCodes, setPaymentQrCodes] = useState({});
  const [qrLoadError, setQrLoadError] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentScreenshot, setPaymentScreenshot] = useState(null);
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [deliveryQuote, setDeliveryQuote] = useState(null);
  const [deliveryQuoteError, setDeliveryQuoteError] = useState('');
  const [loadingDeliveryQuote, setLoadingDeliveryQuote] = useState(false);
  const [deliveryQuoteAttempt, setDeliveryQuoteAttempt] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  const selectedAddress = addresses.find((address) => address.id === selectedAddressId);
  const selectedLatitude = selectedAddress?.lat ?? selectedAddress?.latitude;
  const selectedLongitude = selectedAddress?.lng ?? selectedAddress?.longitude;
  const hasValidCoordinates = selectedLatitude != null
    && selectedLongitude != null
    && Number.isFinite(Number(selectedLatitude))
    && Number.isFinite(Number(selectedLongitude));
  const subtotal = getTotalPrice();
  const couponDiscount = getCouponDiscount();
  const effectiveDistance = deliveryQuote?.distance_km ?? null;
  const deliveryFee = deliveryQuote?.delivery_fee ?? null;
  const total = deliveryFee == null ? null : Math.max(0, subtotal - couponDiscount + deliveryFee);
  const qrProvider = paymentMethod === 'cod' ? deliveryFeePaymentMethod : paymentMethod;
  const selectedQr = paymentQrCodes[qrProvider];
  const hasSelectedQr = typeof selectedQr === 'string' && selectedQr.trim().length > 0;
  const qrAmount = paymentMethod === 'cod' ? deliveryFee : total;
  const availablePoints = user ? getPoints(user.id) : 0;
  const pointsToEarn = total == null ? 0 : Math.floor(total / 100) * POINTS_PER_100_RS;
  const canProceedToPayment = Boolean(selectedAddress && hasValidCoordinates && deliveryQuote && !loadingDeliveryQuote);
  const hasValidMobileNumber = isValidContactNumber(mobileNumber);
  const hasValidAlternativeNumber = !alternativeNumber.trim() || isValidContactNumber(alternativeNumber);
  const canProceedFromAddress = canProceedToPayment && hasValidMobileNumber && hasValidAlternativeNumber;
  const formattedDistance = effectiveDistance == null
    ? null
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(Number(effectiveDistance));

  useEffect(() => {
    setCouponInput(couponCode || '');
  }, [couponCode]);

  useEffect(() => {
    setMobileNumber(user?.phone || user?.phone_number || '');
  }, [user?.id, user?.phone, user?.phone_number]);

  useEffect(() => {
    if (!selectedAddressId && addresses[0]) setSelectedAddressId(addresses[0].id);
  }, [addresses, selectedAddressId]);

  useEffect(() => {
    let active = true;
    getPaymentQrCodes()
      .then((response) => {
        if (active) setPaymentQrCodes(response.data && typeof response.data === 'object' ? response.data : {});
      })
      .catch((error) => {
        if (active) setQrLoadError(error.message || 'Could not load the store payment QR codes.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hasValidCoordinates) {
      setDeliveryQuote(null);
      setDeliveryQuoteError('');
      setLoadingDeliveryQuote(false);
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    setDeliveryQuote(null);
    setDeliveryQuoteError('');
    setLoadingDeliveryQuote(true);
    getDeliveryQuote(Number(selectedLatitude), Number(selectedLongitude), controller.signal)
      .then((quote) => {
        if (active) setDeliveryQuote(quote);
      })
      .catch((error) => {
        if (active && error.name !== 'AbortError') setDeliveryQuoteError(error.message || 'Could not calculate the road route.');
      })
      .finally(() => {
        if (active) setLoadingDeliveryQuote(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [deliveryQuoteAttempt, hasValidCoordinates, selectedLatitude, selectedLongitude]);

  useEffect(() => () => {
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
  }, [screenshotPreview]);

  const handleAddAddress = async (event) => {
    event.preventDefault();
    if (isSavingAddress) return;
    const parsed = parseCoordinatesFromUrl(newAddress.locationUrl);
    const latitude = newAddress.lat ?? parsed.lat;
    const longitude = newAddress.lng ?? parsed.lng;
    if (latitude == null || longitude == null) {
      setCheckoutError('Choose your current location or pin the delivery point on the map before saving.');
      return;
    }
    const addressDetails = {
      ...newAddress,
      lat: Number(latitude),
      lng: Number(longitude),
      fullAddress: [newAddress.street, newAddress.area].filter(Boolean).join(', '),
      locationUrl: newAddress.locationUrl || generateOSMUrl(Number(latitude), Number(longitude)),
    };
    setIsSavingAddress(true);
    try {
      const saved = editingAddressId
        ? await updateAddress(editingAddressId, addressDetails)
        : await addAddress({ ...addressDetails, isDefault: addresses.length === 0 });
      setCheckoutError('');
      setSelectedAddressId(saved?.id || editingAddressId);
      setPaymentScreenshot(null);
      setScreenshotPreview('');
      setCheckoutStep('address');
      setEditingAddressId(null);
      setNewAddress(initialAddress);
      setShowAddForm(false);
    } catch (error) {
      setCheckoutError(error.message || 'Could not sync this address. Please retry.');
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (addressId) => {
    try {
      await deleteAddress(addressId);
      if (selectedAddressId === addressId) setSelectedAddressId(null);
      setCheckoutError('');
    } catch (error) {
      setCheckoutError(error.message || 'Could not sync the address deletion.');
    }
  };

  const handleGPSLocation = async () => {
    setCheckoutError('');
    try {
      const location = await getCurrentGPSLocation();
      setNewAddress((current) => ({
        ...current,
        lat: location.lat,
        lng: location.lng,
        locationUrl: generateOSMUrl(location.lat, location.lng),
      }));
    } catch (error) {
      setCheckoutError(error.message || 'Unable to get your current location.');
    }
  };

  const handleMapLocationSelect = (lat, lng, address = '') => {
    setNewAddress((current) => ({
      ...current,
      lat,
      lng,
      locationUrl: generateOSMUrl(lat, lng),
      street: current.street || address.split(',')[0] || '',
      fullAddress: address,
    }));
    setCheckoutError('');
  };

  const handleLocationUrlChange = (event) => {
    const locationUrl = event.target.value;
    setNewAddress((current) => ({
      ...current,
      locationUrl,
      lat: null,
      lng: null,
      ...parseCoordinatesFromUrl(locationUrl),
    }));
  };

  const handleEditAddress = (address) => {
    setEditingAddressId(address.id);
    setNewAddress({
      ...initialAddress,
      ...address,
      locationUrl: address.locationUrl || generateOSMUrl(address.lat, address.lng),
    });
    setShowAddForm(true);
    setCheckoutError('');
  };

  const handleScreenshotChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/gif'].includes(file.type)) {
      setCheckoutError('Choose a PNG, JPEG, or GIF image of your payment receipt.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCheckoutError('Payment screenshot must be 5MB or smaller.');
      return;
    }
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setPaymentScreenshot(file);
    setScreenshotPreview(URL.createObjectURL(file));
    setCheckoutError('');
  };

  const handleApplyCoupon = async (event) => {
    event.preventDefault();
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

  const handlePlaceOrder = async () => {
    if (checkoutStep !== 'review') return;
    if (!selectedAddress || !user || !deliveryQuote) return;
    if (!hasValidMobileNumber || !hasValidAlternativeNumber) {
      setCheckoutError('Enter a valid mobile number and check the alternative number.');
      setCheckoutStep('address');
      return;
    }
    if (!hasSelectedQr) {
      setCheckoutError(`The store has not added a ${paymentMethods.find((method) => method.id === qrProvider)?.label || 'payment'} QR code yet.`);
      return;
    }
    if (!paymentScreenshot) {
      setCheckoutError('Upload your payment receipt screenshot to confirm the order.');
      return;
    }

    setIsProcessing(true);
    setCheckoutError('');
    try {
      const uploadResult = await uploadPaymentScreenshot(paymentScreenshot);
      const screenshotUrl = uploadResult.path || uploadResult.url;
      const order = await createOrder(
        items,
        selectedAddress,
        paymentMethod,
        couponDiscount,
        user.id,
        0,
        notes,
        couponCode,
        screenshotUrl,
        mobileNumber.trim(),
        effectiveDistance,
        deliveryFee,
        paymentMethod === 'cod' ? deliveryFeePaymentMethod : null,
        alternativeNumber.trim() || null,
      );
      setConfirmedOrder(order);
      useOrdersStore.setState({ selectedOrderId: order.id });
      clearCart();
      setCheckoutStep('success');
    } catch (error) {
      console.error('Order placement failed:', error);
      setCheckoutError(error.message || 'Order could not be placed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!user) {
    return <CheckoutEmptyState message="Please sign in to continue to checkout." actionLabel="Sign in" onAction={() => setPage('login')} />;
  }
  if (items.length === 0 && checkoutStep !== 'success') {
    return <CheckoutEmptyState message={checkoutSettings.emptyMessage || 'Your cart is empty.'} actionLabel="Browse products" onAction={() => setPage('products')} />;
  }

  const panelClass = `min-w-0 rounded-xl border p-3 shadow-sm sm:p-4 ${
    isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#16110F]'
  }`;
  const mainTextClass = isLight ? 'text-gray-900' : 'text-[#F5ECD7]';
  const subTextClass = isLight ? 'text-gray-600' : 'text-[#888888]';
  const cancelCheckout = () => {
    setCheckoutStep('address');
    setPage('home');
  };

  if (checkoutStep === 'success') {
    return (
      <main className={`min-h-[70vh] px-4 py-12 ${isLight ? 'bg-gray-50' : 'bg-[#0D0908]'}`}>
        <div className="mx-auto mb-8 max-w-3xl">
          <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-[#C9A84C]">Checkout flow</p>
          {checkoutSettings.showProgress !== false && <StepIndicator currentStep="success" isLight={isLight} />}
        </div>
        <section className={`mx-auto max-w-xl rounded-3xl border p-8 text-center shadow-2xl sm:p-12 ${panelClass}`}>
          <span role="img" aria-label="Order placed successfully" className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
            <Check size={42} strokeWidth={3} />
          </span>
          <p className={`mt-6 text-xs font-bold uppercase tracking-[0.24em] ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>Order confirmed</p>
          <h1 className={`mt-3 text-3xl font-bold sm:text-4xl ${mainTextClass}`}>Checkout successful</h1>
          <p className={`mt-3 ${subTextClass}`}>Your order has been placed. We’ll verify the payment screenshot and keep you updated.</p>
          {confirmedOrder && (
            <div className={`mt-6 rounded-2xl p-5 text-left ${isLight ? 'bg-gray-50' : 'bg-black/20'}`}>
              <p className={`text-sm font-semibold ${mainTextClass}`}>Order details</p>
              <div className={`mt-3 grid gap-2 text-sm ${subTextClass}`}>
                <p><span className="font-medium">Order number:</span> <span className={`font-bold ${isLight ? 'text-amber-800' : 'text-[#ffd27a]'}`}>#{confirmedOrder.order_number || confirmedOrder.orderNumber || confirmedOrder.id}</span></p>
                <p><span className="font-medium">Delivery to:</span> {[confirmedOrder.address?.label, confirmedOrder.address?.street, confirmedOrder.address?.area].filter(Boolean).join(', ') || 'Address saved with order'}</p>
                <p><span className="font-medium">Payment:</span> {paymentMethods.find((method) => method.id === confirmedOrder.paymentMethod)?.label || confirmedOrder.paymentMethod}</p>
              </div>
              {confirmedOrder.items?.length > 0 && (
                <ul className={`mt-4 space-y-2 border-t pt-3 text-sm ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                  {confirmedOrder.items.map((item, index) => {
                    const product = item.product || item;
                    const itemName = product.name || item.name || 'Item';
                    const itemQuantity = Number(item.quantity) || 1;
                    const itemPrice = Number(product.price ?? item.price ?? 0);
                    return (
                      <li key={`${item.product?.id || item.id || itemName}-${index}`} className={`flex justify-between gap-4 ${subTextClass}`}>
                        <span>{itemName} × {itemQuantity}</span>
                        <span className="shrink-0 font-medium">Rs {(itemPrice * itemQuantity).toLocaleString('en-NP')}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className={`mt-4 flex justify-between border-t pt-3 font-bold ${isLight ? 'border-gray-200 text-gray-900' : 'border-white/10 text-white'}`}>
                <span>Total</span>
                <span>Rs {Number(confirmedOrder.total || 0).toLocaleString('en-NP')}</span>
              </div>
              <p className={`mt-3 text-xs ${subTextClass}`}>Your order is saved. We’ll verify the uploaded payment receipt and update its status.</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setPage('order-tracking')}
            className="mt-8 w-full rounded-xl bg-[#C9A84C] px-5 py-4 font-bold text-black transition hover:bg-[#E5B860]"
          >
            Track my order
          </button>
          <button type="button" onClick={() => setPage('home')} className={`mt-4 text-sm font-semibold ${subTextClass}`}>
            Continue shopping
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className={`min-h-screen px-3 pb-12 sm:px-6 lg:px-8 ${isLight ? 'bg-gray-50' : 'bg-[#0D0908]'}`}>
      <div className="mx-auto max-w-[1440px] py-6 sm:py-10">
        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C9A84C]">Checkout flow</p>
            <h1 className={`mt-2 text-2xl font-bold sm:text-3xl ${mainTextClass}`}>
              {checkoutSettings.title || 'Secure, simple checkout'}
            </h1>
            <p className={`mt-1 text-sm ${subTextClass}`}>{checkoutSettings.description || 'From cart to delivery — simple, secure, and rewarding.'}</p>
          </div>
          <p className={`text-sm ${subTextClass}`}>{items.length} {items.length === 1 ? 'item' : 'items'} in your order</p>
        </div>
        {checkoutSettings.showProgress !== false && <StepIndicator currentStep={checkoutStep} isLight={isLight} />}

        {checkoutError && (
          <p role="alert" className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">
            {checkoutError}
          </p>
        )}

        <div className="mx-auto mt-6 grid max-w-2xl grid-cols-1 items-start gap-4">
          <div className="contents">
            {checkoutStep === 'cart' && <section className={panelClass}>
              <div className="mb-3 flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[#C9A84C]" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C]">Step 1 · Cart Review</p>
                  <h2 className={`text-sm font-bold ${mainTextClass}`}>Your cart ({items.length})</h2>
                </div>
              </div>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {items.map((item) => (
                  <div key={item.product.id} className={`flex gap-2 border-b pb-2 last:border-0 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                    <img src={item.product.image} alt="" className="h-12 w-10 shrink-0 rounded-lg bg-white object-contain p-1" />
                    <div className="min-w-0 flex-1">
                      <p className={`line-clamp-2 text-xs font-semibold ${mainTextClass}`}>{item.product.name}</p>
                      <p className="mt-0.5 text-xs font-bold text-[#C9A84C]">Rs {Number(item.product.price).toLocaleString()}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <button type="button" aria-label={`Decrease ${item.product.name} quantity`} onClick={() => updateQuantity(item.product.id, item.quantity - 1)} className={`rounded border p-1 ${isLight ? 'border-gray-200' : 'border-white/10'}`}><Minus size={11} /></button>
                        <span className={`min-w-4 text-center text-xs ${mainTextClass}`}>{item.quantity}</span>
                        <button type="button" aria-label={`Increase ${item.product.name} quantity`} onClick={() => updateQuantity(item.product.id, item.quantity + 1)} className={`rounded border p-1 ${isLight ? 'border-gray-200' : 'border-white/10'}`}><Plus size={11} /></button>
                        <button type="button" onClick={() => removeItem(item.product.id)} className="ml-auto text-[10px] font-semibold text-red-400">Remove</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className={`mt-3 flex justify-between border-t pt-2 text-xs ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                <span className={subTextClass}>Subtotal</span><strong className={mainTextClass}>Rs {subtotal.toLocaleString()}</strong>
              </div>
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={cancelCheckout}
                  className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                    isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-50' : 'border-white/15 text-gray-300 hover:bg-white/5'
                  }`}
                >
                  <ArrowLeft size={16} /> Back to store
                </button>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={() => { setCheckoutError(''); setCheckoutStep('address'); }}
                  className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#C9A84C] px-3 py-2.5 text-sm font-bold text-black transition hover:bg-[#E5B860] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Proceed to address
                </button>
              </div>
            </section>}

              {checkoutStep === 'address' && <section className={panelClass}>
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#C9A84C]/15 text-[#C9A84C]"><MapPin size={20} /></span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C]">Step 2 · Delivery</p>
                    <h2 className={`text-base font-bold ${mainTextClass}`}>Delivery address</h2>
                    <p className={`mt-0.5 text-sm ${subTextClass}`}>Choose a saved address or pin your current location.</p>
                  </div>
                </div>

                <div className="mt-5 space-y-3">
                  {addresses.map((address) => (
                    <label
                      key={address.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                        selectedAddressId === address.id
                          ? 'border-[#C9A84C] bg-[#C9A84C]/10'
                          : isLight ? 'border-gray-200 bg-gray-50 hover:border-gray-300' : 'border-white/10 bg-black/20 hover:border-white/20'
                      }`}
                    >
                      <input
                        type="radio"
                        name="delivery-address"
                        value={address.id}
                        checked={selectedAddressId === address.id}
                        onChange={() => {
                          setSelectedAddressId(address.id);
                          setPaymentScreenshot(null);
                          setScreenshotPreview('');
                          setCheckoutStep('address');
                          setCheckoutError('');
                        }}
                        className="mt-1 accent-[#C9A84C]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`block font-bold ${mainTextClass}`}>{address.label || 'Saved address'}</span>
                        <span className={`mt-1 block text-sm ${subTextClass}`}>
                          {[address.street, address.area, address.landmark].filter(Boolean).join(', ') || 'Pinned delivery location'}
                        </span>
                      </span>
                      <span className="flex shrink-0 gap-3">
                        <button type="button" onClick={(event) => { event.preventDefault(); handleEditAddress(address); }} className="text-xs font-semibold text-[#C9A84C]">
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${address.label || 'saved'} address`}
                          onClick={async (event) => {
                            event.preventDefault();
                            await handleDeleteAddress(address.id);
                          }}
                          className="text-red-400"
                        >
                          <Trash2 size={15} />
                        </button>
                      </span>
                    </label>
                  ))}
                </div>

                {!showAddForm ? (
                  <button
                    type="button"
                  onClick={() => { setEditingAddressId(null); setNewAddress(initialAddress); setShowAddForm(true); setCheckoutError(''); }}
                    className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-3 text-sm font-semibold ${
                      isLight ? 'border-gray-300 text-gray-700 hover:border-[#C9A84C]' : 'border-white/20 text-gray-300 hover:border-[#C9A84C] hover:text-[#C9A84C]'
                    }`}
                  >
                    <Plus size={17} /> Add another delivery address
                  </button>
                ) : (
                  <form onSubmit={handleAddAddress} className={`mt-5 space-y-4 rounded-2xl border p-4 sm:p-5 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                    <h3 className={`font-bold ${mainTextClass}`}>{editingAddressId ? 'Edit delivery address' : addresses.length ? 'Add a delivery address' : 'Set your delivery address'}</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        required
                        aria-label="Address label"
                        value={newAddress.label}
                        onChange={(event) => setNewAddress({ ...newAddress, label: event.target.value })}
                        placeholder="Label (Home, Work)"
                        className="input-field w-full"
                      />
                      <input
                        aria-label="Area or city"
                        value={newAddress.area}
                        onChange={(event) => setNewAddress({ ...newAddress, area: event.target.value })}
                        placeholder="Area or city"
                        className="input-field w-full"
                      />
                    </div>
                    <input
                      required
                      aria-label="Street address"
                      value={newAddress.street}
                      onChange={(event) => setNewAddress({ ...newAddress, street: event.target.value })}
                      placeholder="Street address"
                      className="input-field w-full"
                    />
                    <input
                      aria-label="Nearby landmark"
                      value={newAddress.landmark}
                      onChange={(event) => setNewAddress({ ...newAddress, landmark: event.target.value })}
                      placeholder="Nearby landmark (optional)"
                      className="input-field w-full"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleGPSLocation}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#C9A84C] px-4 py-2.5 text-sm font-bold text-black"
                      >
                        <Navigation size={16} /> Use current location
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapModalOpen(true)}
                        className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold ${isLight ? 'border-gray-300' : 'border-white/20'}`}
                      >
                        <MapPin size={16} /> Choose on map
                      </button>
                    </div>
                    <input
                      type="text"
                      aria-label="Map link"
                      value={newAddress.locationUrl}
                      onChange={handleLocationUrlChange}
                      placeholder="Or paste a Google/OSM map link"
                      className="input-field w-full"
                    />
                    <p className={`text-xs ${newAddress.lat != null && newAddress.lng != null ? 'text-emerald-500' : subTextClass}`}>
                      {newAddress.lat != null && newAddress.lng != null ? 'Map pin selected' : 'A map pin is required to calculate the road delivery fee.'}
                    </p>
                    <div className="flex gap-3">
                      <button type="submit" disabled={isSavingAddress} className="flex-1 rounded-xl bg-[#C9A84C] px-4 py-3 text-sm font-bold text-black disabled:cursor-not-allowed disabled:opacity-60">
                        {isSavingAddress ? 'Syncing address…' : editingAddressId ? 'Update address' : 'Save address'}
                      </button>
                      {addresses.length > 0 && (
                        <button type="button" onClick={() => { setShowAddForm(false); setEditingAddressId(null); setNewAddress(initialAddress); }} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${isLight ? 'border-gray-300' : 'border-white/20'}`}>
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                )}

                <div className={`mt-5 rounded-2xl border p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-black/20'}`}>
                  <h3 className={`text-sm font-bold ${mainTextClass}`}>Contact numbers</h3>
                  <p className={`mt-1 text-xs ${subTextClass}`}>The rider may use these numbers to coordinate your delivery.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="checkout-mobile-number" className={`mb-1.5 block text-xs font-semibold ${mainTextClass}`}>Mobile number</label>
                      <input
                        id="checkout-mobile-number"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        maxLength={20}
                        value={mobileNumber}
                        onChange={(event) => { setMobileNumber(event.target.value); setCheckoutError(''); }}
                        aria-invalid={!hasValidMobileNumber}
                        className="input-field w-full"
                        placeholder="98XXXXXXXX"
                      />
                      {!hasValidMobileNumber && <p role="alert" className="mt-1 text-xs text-red-500">Enter a valid phone number.</p>}
                    </div>
                    <div>
                      <label htmlFor="checkout-alternative-number" className={`mb-1.5 block text-xs font-semibold ${mainTextClass}`}>Alternative number <span className="font-normal opacity-70">(optional)</span></label>
                      <input
                        id="checkout-alternative-number"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        maxLength={20}
                        value={alternativeNumber}
                        onChange={(event) => { setAlternativeNumber(event.target.value); setCheckoutError(''); }}
                        aria-invalid={!hasValidAlternativeNumber}
                        className="input-field w-full"
                        placeholder="Alternative contact number"
                      />
                      {!hasValidAlternativeNumber && <p role="alert" className="mt-1 text-xs text-red-500">Enter a valid phone number or leave it blank.</p>}
                    </div>
                  </div>
                </div>

                {selectedAddress && (
                  <div className={`mt-5 rounded-2xl p-4 ${isLight ? 'bg-gray-50' : 'bg-black/20'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className={`text-sm font-semibold ${mainTextClass}`}>Delivery charge</p>
                        <p className={`mt-1 text-xs ${subTextClass}`}>
                          {loadingDeliveryQuote
                            ? 'Calculating road distance...'
                            : deliveryQuoteError
                              ? 'Could not calculate the road route.'
                              : effectiveDistance == null
                                ? 'Choose a pinned location to calculate the charge.'
                                : `${formattedDistance} km road distance`}
                        </p>
                      </div>
                      <p className={`text-right font-bold ${mainTextClass}`}>
                        {loadingDeliveryQuote ? 'Calculating…' : deliveryFee == null ? '—' : `Rs ${deliveryFee.toLocaleString()}`}
                      </p>
                    </div>
                    {deliveryQuoteError && <p role="alert" className="mt-2 text-xs text-red-500">{deliveryQuoteError}</p>}
                  </div>
                )}
                <label htmlFor="delivery-instructions" className={`mt-4 block text-xs font-semibold ${mainTextClass}`}>Delivery instructions (optional)</label>
                <textarea
                  id="delivery-instructions"
                  value={notes}
                  maxLength={500}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Landmark, gate details, or delivery instructions"
                  className="input-field mt-2 min-h-16 w-full resize-y text-xs"
                />
                <div className="mt-4 flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setCheckoutError(''); setCheckoutStep('cart'); }}
                    className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                      isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-50' : 'border-white/15 text-gray-300 hover:bg-white/5'
                    }`}
                  >
                    <ArrowLeft size={16} /> Back
                  </button>
                  <button
                    type="button"
                    disabled={checkoutStep !== 'address' || !canProceedFromAddress}
                    onClick={() => { setCheckoutError(''); setCheckoutStep('points'); }}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#C9A84C] px-3 py-2.5 text-sm font-bold text-black transition hover:bg-[#E5B860] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Continue to points
                  </button>
                </div>
              </section>}

                {checkoutStep === 'payment' && <section className={panelClass}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#C9A84C]/15 text-[#C9A84C]"><CreditCard size={20} /></span>
                    <div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C]">Step 4 · Payment</p>
                        <h2 className={`text-base font-bold ${mainTextClass}`}>Choose payment method</h2>
                      </div>
                      <p className={`mt-0.5 text-sm ${subTextClass}`}>Select how you would like to pay for this order.</p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-1">
                    {paymentMethods.map((method) => (
                      <label
                        key={method.id}
                        className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 transition sm:gap-3 sm:rounded-2xl sm:p-4 ${
                          paymentMethod === method.id
                            ? 'border-[#C9A84C] bg-[#C9A84C]/10'
                            : isLight ? 'border-gray-200 bg-gray-50 hover:border-gray-300' : 'border-white/10 bg-black/20 hover:border-white/20'
                        }`}
                      >
                        <input
                          type="radio"
                          name="payment-method"
                          value={method.id}
                          checked={paymentMethod === method.id}
                          onChange={() => { setPaymentMethod(method.id); setPaymentScreenshot(null); setScreenshotPreview(''); setCheckoutStep('payment'); setCheckoutError(''); }}
                          className="mt-0.5 shrink-0 accent-[#C9A84C]"
                        />
                        <span className="min-w-0">
                          <span className={`block text-xs font-bold leading-tight sm:text-sm ${mainTextClass}`}>{method.label}</span>
                          <span className={`mt-1 line-clamp-2 block text-[10px] leading-snug sm:text-xs ${subTextClass}`}>{method.detail}</span>
                        </span>
                      </label>
                    ))}
                  </div>

                  {paymentMethod === 'cod' && (
                    <div className="mt-4 sm:mt-5">
                      <p className={`text-xs font-semibold sm:text-sm ${mainTextClass}`}>Pay the delivery charge now using</p>
                      <div className="mt-2 grid grid-cols-3 gap-2 sm:mt-3 sm:flex sm:flex-wrap">
                        {walletMethods.map((method) => (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => { setDeliveryFeePaymentMethod(method.id); setPaymentScreenshot(null); setScreenshotPreview(''); setCheckoutStep('payment'); }}
                            className={`rounded-lg border px-2 py-2 text-xs font-semibold transition sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-sm ${
                              deliveryFeePaymentMethod === method.id
                                ? 'border-[#C9A84C] bg-[#C9A84C]/10 text-[#C9A84C]'
                                : isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-300'
                            }`}
                          >
                            {method.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>}

                {checkoutStep === 'payment' && <section className={panelClass}>
                  <div className={`rounded-xl border p-3 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C]">Step 4 · Scan & Pay</p>
                          <h3 className={`font-bold ${mainTextClass}`}>{paymentMethods.find((method) => method.id === qrProvider)?.label} store QR</h3>
                        </div>
                        <p className={`mt-1 text-sm ${subTextClass}`}>
                          {paymentMethod === 'cod' ? 'Pay the delivery fee now. Pay the remaining balance in cash to the rider.' : 'Scan this store QR and pay the full order total.'}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#C9A84C]/15 px-3 py-1.5 text-sm font-bold text-[#C9A84C]">
                        {qrAmount == null ? 'Amount pending' : `Rs ${qrAmount.toLocaleString()}`}
                      </span>
                    </div>

                    {qrLoadError ? (
                      <p role="alert" className="mt-4 text-sm text-red-500">{qrLoadError}</p>
                    ) : hasSelectedQr ? (
                      <img
                        src={imageUrl(selectedQr)}
                        alt={`${paymentMethods.find((method) => method.id === qrProvider)?.label} payment QR`}
                        className="mx-auto mt-4 aspect-square w-40 rounded-xl bg-white object-contain p-2 sm:mt-5 sm:w-56 sm:p-3"
                      />
                    ) : (
                      <div className={`mt-5 rounded-xl border border-dashed p-6 text-center ${isLight ? 'border-gray-300' : 'border-white/20'}`}>
                        <p className={`font-semibold ${mainTextClass}`}>Payment QR not available</p>
                        <p className={`mt-2 text-sm ${subTextClass}`}>The store needs to upload this QR in Admin → Settings before this method can be used.</p>
                      </div>
                    )}
                  </div>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => { setCheckoutError(''); setCheckoutStep('points'); }}
                      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                        isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-50' : 'border-white/15 text-gray-300 hover:bg-white/5'
                      }`}
                    >
                      <ArrowLeft size={16} /> Back
                    </button>
                    <button
                      type="button"
                      disabled={checkoutStep !== 'payment' || !hasSelectedQr}
                      onClick={() => { setCheckoutError(''); setCheckoutStep('upload'); }}
                      className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#C9A84C] px-3 py-2.5 text-sm font-bold text-black transition hover:bg-[#E5B860] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Continue
                    </button>
                  </div>

                </section>}

                {checkoutStep === 'upload' && <section className={panelClass}>
                  <div>
                    <label className={`mb-2 block text-sm font-bold ${mainTextClass}`} htmlFor="payment-screenshot">
                      <span className="mb-1 block text-[10px] uppercase tracking-wider text-[#C9A84C]">Step 5 · Upload Proof</span>
                      Payment receipt screenshot
                    </label>
                    <p className={`mb-3 text-xs ${subTextClass}`}>
                      Upload a screenshot showing your {paymentMethods.find((method) => method.id === qrProvider)?.label} payment.
                    </p>
                    {screenshotPreview ? (
                      <div className="relative w-fit">
                        <img src={screenshotPreview} alt="Payment receipt preview" className="max-h-60 max-w-full rounded-xl border border-white/10 object-contain" />
                        <button
                          type="button"
                          aria-label="Remove payment screenshot"
                          onClick={() => { setPaymentScreenshot(null); setScreenshotPreview(''); }}
                          className="absolute -right-3 -top-3 rounded-full bg-red-500 p-2 text-white"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : (
                      <label className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition hover:border-[#C9A84C] ${
                        isLight ? 'border-gray-300 bg-gray-50' : 'border-white/15 bg-black/20'
                      }`}>
                        <input id="payment-screenshot" type="file" accept="image/png,image/jpeg,image/gif" onChange={handleScreenshotChange} className="sr-only" />
                        <span className={`font-semibold ${mainTextClass}`}>Choose payment screenshot</span>
                        <span className={`mt-1 text-xs ${subTextClass}`}>PNG, JPG or GIF, up to 5MB</span>
                      </label>
                    )}
                  </div>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => { setCheckoutError(''); setCheckoutStep('payment'); }}
                      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                        isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-50' : 'border-white/15 text-gray-300 hover:bg-white/5'
                      }`}
                    >
                      <ArrowLeft size={16} /> Back
                    </button>
                    <button
                      type="button"
                      disabled={checkoutStep !== 'upload' || !paymentScreenshot}
                      onClick={() => { setCheckoutError(''); setCheckoutStep('review'); }}
                      className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#C9A84C] px-3 py-2.5 text-sm font-bold text-black transition hover:bg-[#E5B860] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Continue to review
                    </button>
                  </div>
                </section>}

                {checkoutStep === 'points' && <section className={panelClass}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C]">Step 3 · Rewards & Offers</p>
                  <h2 className={`mt-1 text-sm font-bold ${mainTextClass}`}>Royalty points</h2>
                  <div className={`mt-3 rounded-lg p-3 ${isLight ? 'bg-amber-50' : 'bg-[#C9A84C]/10'}`}>
                    <p className={`text-xs ${subTextClass}`}>Available balance</p>
                    <p className="mt-1 text-lg font-bold text-[#C9A84C]">{availablePoints} points</p>
                  </div>
                  <p className={`mt-3 text-xs ${subTextClass}`}>
                    You have {availablePoints} points and will earn about {pointsToEarn} points when this order is delivered. Points will be redeemable for reward items from the store, not as a bill discount.
                  </p>
                  <form onSubmit={handleApplyCoupon} className="mt-4">
                    <label htmlFor="checkout-coupon" className={`mb-1.5 flex items-center gap-1.5 text-xs font-semibold ${mainTextClass}`}><Tag size={13} className="text-[#C9A84C]" /> Coupon code</label>
                    <div className="flex gap-1.5">
                      <input
                        id="checkout-coupon"
                        value={couponInput}
                        onChange={(event) => setCouponInput(event.target.value)}
                        placeholder="Enter code"
                        disabled={Boolean(couponCode)}
                        className={`min-w-0 flex-1 rounded-lg border px-2 py-2 text-xs ${isLight ? 'border-gray-200 bg-white text-gray-900' : 'border-white/10 bg-black/30 text-white'}`}
                      />
                      {couponCode ? (
                        <button type="button" onClick={() => { removeCoupon(); setCouponMessage('Coupon removed.'); }} className="rounded-lg border border-red-400/30 px-2 text-[10px] font-semibold text-red-400">Remove</button>
                      ) : (
                        <button type="submit" disabled={isApplyingCoupon} className="rounded-lg bg-[#C9A84C] px-3 text-xs font-bold text-black disabled:opacity-60">{isApplyingCoupon ? '...' : 'Apply'}</button>
                      )}
                    </div>
                    {couponCode && <p className="mt-2 text-[10px] text-emerald-500">Applied: {couponCode} · Rs {couponDiscount.toLocaleString()} off</p>}
                    {couponMessage && <p role="status" className={`mt-2 text-[10px] ${couponCode ? 'text-emerald-500' : 'text-amber-500'}`}>{couponMessage}</p>}
                  </form>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => { setCheckoutError(''); setCheckoutStep('address'); }}
                      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                        isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-50' : 'border-white/15 text-gray-300 hover:bg-white/5'
                      }`}
                    >
                      <ArrowLeft size={16} /> Back
                    </button>
                    <button
                      type="button"
                      disabled={checkoutStep !== 'points'}
                      onClick={() => { setCheckoutError(''); setCheckoutStep('payment'); }}
                      className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#C9A84C] px-3 py-2.5 text-sm font-bold text-black transition hover:bg-[#E5B860] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Continue to payment
                    </button>
                  </div>
                </section>}

          </div>

          {checkoutStep === 'review' && <aside className="space-y-4">
            <section className={panelClass}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C]">Step 6 · Review</p>
              <h2 className={`mt-1 text-base font-bold ${mainTextClass}`}>Order summary</h2>
              <div className={`mt-3 rounded-xl p-3 text-xs ${isLight ? 'bg-gray-50' : 'bg-black/20'}`}>
                <p className={subTextClass}>Mobile number: <span className={mainTextClass}>{mobileNumber}</span></p>
                <p className={`mt-1 ${subTextClass}`}>Alternative number: <span className={mainTextClass}>{alternativeNumber.trim() || 'Not provided'}</span></p>
              </div>
              <div className="mt-5 max-h-56 space-y-3 overflow-y-auto pr-1">
                {items.map((item) => (
                  <div key={item.product.id} className="flex justify-between gap-3 text-sm">
                    <span className={`min-w-0 ${subTextClass}`}>{item.product.name} × {item.quantity}</span>
                    <span className={`shrink-0 font-semibold ${mainTextClass}`}>Rs {(item.product.price * item.quantity).toLocaleString()}</span>
                  </div>
                ))}
              </div>
              <div className={`mt-5 space-y-3 border-t pt-4 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                <div className={`flex justify-between text-sm ${subTextClass}`}><span>Products</span><span>Rs {subtotal.toLocaleString()}</span></div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-sm text-emerald-500">
                    <span>Coupon{couponCode ? ` (${couponCode})` : ''}</span>
                    <span>-Rs {couponDiscount.toLocaleString()}</span>
                  </div>
                )}
                <div className={`flex justify-between text-sm ${subTextClass}`}>
                  <span>Delivery charge</span>
                  <span>{deliveryFee == null ? (loadingDeliveryQuote ? 'Calculating…' : '—') : `Rs ${deliveryFee.toLocaleString()}`}</span>
                </div>
                <div className={`flex justify-between border-t pt-4 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                  <span className={`font-bold ${mainTextClass}`}>Total bill</span>
                  <span className="text-xl font-black text-[#C9A84C]">{total == null ? '—' : `Rs ${total.toLocaleString()}`}</span>
                </div>
              </div>
              <div className="mt-6 flex gap-3">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => { setCheckoutError(''); setCheckoutStep('upload'); }}
                  className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-50' : 'border-white/15 text-gray-300 hover:bg-white/5'
                  }`}
                >
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  type="button"
                  disabled={checkoutStep !== 'review' || isProcessing || !hasSelectedQr || !paymentScreenshot || total == null}
                  onClick={handlePlaceOrder}
                  className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[#C9A84C] px-4 py-3 text-sm font-bold text-black transition hover:bg-[#E5B860] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isProcessing ? 'Confirming order…' : checkoutSettings.placeOrderText || 'Place order'}
                </button>
              </div>
              <p className={`mt-3 text-center text-xs ${subTextClass}`}>
                {checkoutStep === 'review' ? 'Your order is not sent until you place it.' : 'Continue through each checkout step to place your order.'}
              </p>
              {checkoutStep === 'address' && !selectedAddress && (
                <p className="mt-3 text-center text-xs text-amber-500">Select or add a delivery address to continue.</p>
              )}
              {checkoutStep === 'address' && selectedAddress && !hasValidCoordinates && (
                <p className="mt-3 text-center text-xs text-amber-500">Add a map pin to calculate your delivery charge.</p>
              )}
              {checkoutStep === 'address' && deliveryQuoteError && (
                <p role="alert" className="mt-3 text-center text-xs text-red-500">{deliveryQuoteError}</p>
              )}
              {checkoutStep === 'payment' && !hasSelectedQr && (
                <p className="mt-3 text-center text-xs text-amber-500">Payment is unavailable until the store QR is configured.</p>
              )}
            </section>
            <div className={`flex items-center justify-center gap-2 text-xs ${subTextClass}`}>
              <ShieldCheck size={15} className="text-emerald-500" />
              {checkoutSettings.paymentNotice || 'Payment is verified by the store before processing.'}
            </div>
          </aside>}
        </div>
      </div>

      <LocationMapModal
        isOpen={mapModalOpen}
        onClose={() => setMapModalOpen(false)}
        initialLat={newAddress.lat}
        initialLng={newAddress.lng}
        onLocationSelect={handleMapLocationSelect}
        isLight={isLight}
      />
    </main>
  );
}
