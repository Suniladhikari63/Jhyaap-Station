import { create } from 'zustand';
import { validateCoupon } from '@/lib/backendAPI';
import { getCustomerAppData, putCustomerAppData } from '@/lib/customerDataAPI';
import { getCustomerAccessToken } from '@/lib/customerAuthSession';
import { showActionFeedback } from '../../../../shared/actionFeedback.js';

let cartSyncTimer = null;
let cartSyncQueue = Promise.resolve();
let pendingCartItems = null;
let pendingCartToken = null;

function scheduleCartSync(items) {
  const token = getCustomerAccessToken();
  if (!token) return;

  pendingCartItems = items;
  pendingCartToken = token;
  if (cartSyncTimer) clearTimeout(cartSyncTimer);
  cartSyncTimer = setTimeout(() => {
    cartSyncTimer = null;
    const snapshot = pendingCartItems;
    const snapshotToken = pendingCartToken;
    pendingCartItems = null;
    pendingCartToken = null;

    cartSyncQueue = cartSyncQueue.catch(() => {}).then(async () => {
      if (!snapshot || snapshotToken !== getCustomerAccessToken()) return;
      try {
        await putCustomerAppData('cart', snapshot);
        if (!pendingCartItems) showActionFeedback('Cart synced.');
      } catch (error) {
        if (!pendingCartItems) {
          showActionFeedback(error.message || 'Cart could not sync. Your changes remain on this device.', 'error');
        }
      }
    });
  }, 250);
}

export const useCartStore = create((set, get) => ({
  items: [],
  couponCode: null,
  couponDiscount: 0,
  pointsToRedeem: 0,

  hydrateFromSupabase: async () => {
    if (!getCustomerAccessToken()) return;
    try {
      const remote = await getCustomerAppData('cart');
      let items = remote.data;
      if (!remote.exists) {
        const legacy = JSON.parse(localStorage.getItem('jhyaap_cart') || '[]');
        if (Array.isArray(legacy) && legacy.length) items = await putCustomerAppData('cart', legacy);
        localStorage.removeItem('jhyaap_cart');
      }
      set({ items: Array.isArray(items) ? items : [] });
    } catch (error) {
      console.error('Cart could not be loaded from Supabase:', error);
      showActionFeedback(error.message || 'Cart could not sync.', 'error');
    }
  },

  resetForLogout: () => {
    if (cartSyncTimer) clearTimeout(cartSyncTimer);
    cartSyncTimer = null;
    pendingCartItems = null;
    pendingCartToken = null;
    set({ items: [], couponCode: null, couponDiscount: 0, pointsToRedeem: 0 });
  },

  addItem: (product) => {
    set((state) => {
      const existing = state.items.find((item) => item.product.id === product.id);
      let updated;
      if (existing) {
        updated = state.items.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      } else {
        updated = [...state.items, { product, quantity: 1 }];
      }
      scheduleCartSync(updated);
      return { items: updated };
    });
  },

  removeItem: (productId) => {
    set((state) => {
      const updated = state.items.filter((item) => item.product.id !== productId);
      scheduleCartSync(updated);
      return { items: updated };
    });
  },

  updateQuantity: (productId, quantity) => {
    if (quantity <= 0) {
      get().removeItem(productId);
      return;
    }
    set((state) => {
      const updated = state.items.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item
      );
      scheduleCartSync(updated);
      return { items: updated };
    });
  },

  clearCart: () => {
    scheduleCartSync([]);
    set({ items: [], couponCode: null, couponDiscount: 0, pointsToRedeem: 0 });
  },

  applyCoupon: async (code) => {
    const normalizedCode = String(code || '').trim().toUpperCase();
    if (!normalizedCode) return { success: false, message: 'Enter a coupon code.' };
    try {
      const result = await validateCoupon(normalizedCode, get().getTotalPrice());
      if (!result.valid) return { success: false, message: result.message || 'Coupon is not valid.' };
      set({ couponCode: normalizedCode, couponDiscount: Number(result.discount_amount || 0) });
      return { success: true, message: result.message };
    } catch (error) {
      return { success: false, message: error.message || 'Unable to validate coupon.' };
    }
  },
  removeCoupon: () => {
    set({ couponCode: null, couponDiscount: 0 });
  },

  setPointsToRedeem: (points) => {
    set({ pointsToRedeem: Math.max(0, points) });
  },

  getTotalItems: () => {
    return get().items.reduce((sum, item) => sum + item.quantity, 0);
  },

  getTotalPrice: () => {
    return get().items.reduce(
      (sum, item) => sum + item.product.price * item.quantity,
      0
    );
  },

  getDiscount: () => {
    return 0;
  },

  getCouponDiscount: () => Number(get().couponDiscount || 0),

  getPointsDiscount: () => {
    return 0;
  },

  getDeliveryFee: (distanceKm = 0) => {
    return Math.max(100, distanceKm * 30);
  },

  getFinalTotal: (distanceKm = 0) => {
    return Math.max(
      0,
      get().getTotalPrice() -
        get().getCouponDiscount() +
        get().getDeliveryFee(distanceKm)
    );
  },
  getItemQuantity: (productId) => {
    const item = get().items.find((i) => i.product.id === productId);
    return item ? item.quantity : 0;
  },
}));
