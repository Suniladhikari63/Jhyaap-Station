import { create } from 'zustand';

const generateAddressId = () => `addr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
const generateReviewId = () => `rev_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

import { DELIVERY_FEE_BY_AREA } from '@/data/deliveryAreas';
import { getCustomerAppData, putCustomerAppData } from '@/lib/customerDataAPI';
import { getCustomerAccessToken } from '@/lib/customerAuthSession';
import { showActionFeedback } from '../../../../shared/actionFeedback.js';

let addressesSyncQueue = Promise.resolve();
let reviewsSyncQueue = Promise.resolve();

function queueCustomerDataSync(queue, key, data) {
  const token = getCustomerAccessToken();
  if (!token) {
    const legacy = JSON.parse(localStorage.getItem('jhyaap_customer') || '{}');
    localStorage.setItem('jhyaap_customer', JSON.stringify({ ...legacy, [key]: data }));
    return Promise.resolve(false);
  }
  const nextSync = queue.catch(() => {}).then(() => {
    if (getCustomerAccessToken() !== token) {
      throw new Error('Your session changed before the data finished syncing. Please retry.');
    }
    return putCustomerAppData(key, data);
  });
  if (key === 'addresses') addressesSyncQueue = nextSync;
  else reviewsSyncQueue = nextSync;
  return nextSync.then(() => true);
}

export const useCustomerStore = create((set, get) => ({
  addresses: [],
  reviews: [],

  hydrateFromSupabase: async () => {
    try {
      const legacy = JSON.parse(localStorage.getItem('jhyaap_customer') || '{}');
      if (!getCustomerAccessToken()) {
        set({
          addresses: Array.isArray(legacy.addresses) ? legacy.addresses : [],
          reviews: Array.isArray(legacy.reviews) ? legacy.reviews : [],
        });
        return;
      }
      const [addressesRemote, reviewsRemote] = await Promise.all([
        getCustomerAppData('addresses'),
        getCustomerAppData('reviews'),
      ]);
      const addresses = !addressesRemote.exists && Array.isArray(legacy.addresses) ? legacy.addresses : addressesRemote.data;
      const reviews = !reviewsRemote.exists && Array.isArray(legacy.reviews) ? legacy.reviews : reviewsRemote.data;
      await Promise.all([
        !addressesRemote.exists && addresses.length ? putCustomerAppData('addresses', addresses) : Promise.resolve(),
        !reviewsRemote.exists && reviews.length ? putCustomerAppData('reviews', reviews) : Promise.resolve(),
      ]);
      localStorage.removeItem('jhyaap_customer');
      set({ addresses: Array.isArray(addresses) ? addresses : [], reviews: Array.isArray(reviews) ? reviews : [] });
    } catch (error) {
      console.error('Customer data could not be loaded from Supabase:', error);
      showActionFeedback(error.message || 'Customer data could not sync.', 'error');
    }
  },

  resetForLogout: () => set({ addresses: [], reviews: [] }),

  addAddress: async (address) => {
    const newAddress = {
      ...address,
      id: generateAddressId(),
      label: address.label || 'Delivery Location',
      area: address.area || '',
      street: address.street || address.fullAddress || '',
      deliveryFee: 100, // Base fee, will be calculated based on distance
      // Ensure coordinates and address are preserved
      lat: address.lat ?? null,
      lng: address.lng ?? null,
      locationUrl: address.locationUrl || '',
      // Preserve the full address if provided (from reverse geocoding)
      fullAddress: address.fullAddress || '',
    };
    const previous = get().addresses;
    const updated = [...previous, newAddress];
    set({ addresses: updated });
    showActionFeedback('Saving address…', 'info');
    try {
      const synced = await queueCustomerDataSync(addressesSyncQueue, 'addresses', updated);
      showActionFeedback(synced ? 'Address saved and synced.' : 'Address saved on this device.');
    } catch (error) {
      if (get().addresses === updated) set({ addresses: previous });
      throw error;
    }
    return newAddress;
  },

  updateAddress: async (id, updates) => {
    const previous = get().addresses;
    const updated = previous.map((addr) => addr.id === id ? { ...addr, ...updates } : addr);
    set({ addresses: updated });
    showActionFeedback('Updating address…', 'info');
    try {
      const synced = await queueCustomerDataSync(addressesSyncQueue, 'addresses', updated);
      showActionFeedback(synced ? 'Address updated and synced.' : 'Address updated on this device.');
    } catch (error) {
      if (get().addresses === updated) set({ addresses: previous });
      throw error;
    }
    return updated.find((address) => address.id === id);
  },

  deleteAddress: async (id) => {
    const previous = get().addresses;
    const updated = previous.filter((addr) => addr.id !== id);
    set({ addresses: updated });
    showActionFeedback('Removing address…', 'info');
    try {
      const synced = await queueCustomerDataSync(addressesSyncQueue, 'addresses', updated);
      showActionFeedback(synced ? 'Address deleted and synced.' : 'Address deleted on this device.');
    } catch (error) {
      if (get().addresses === updated) set({ addresses: previous });
      throw error;
    }
  },

  setDefaultAddress: async (id) => {
    const previous = get().addresses;
    const updated = previous.map((addr) => ({ ...addr, isDefault: addr.id === id }));
    set({ addresses: updated });
    showActionFeedback('Updating default address…', 'info');
    try {
      const synced = await queueCustomerDataSync(addressesSyncQueue, 'addresses', updated);
      showActionFeedback(synced ? 'Default address updated and synced.' : 'Default address updated on this device.');
    } catch (error) {
      if (get().addresses === updated) set({ addresses: previous });
      throw error;
    }
  },

  addReview: async (review) => {
    const newReview = {
      ...review,
      id: generateReviewId(),
      createdAt: new Date().toISOString(),
    };
    const previous = get().reviews;
    const updated = [...previous, newReview];
    set({ reviews: updated });
    showActionFeedback('Saving review…', 'info');
    try {
      const synced = await queueCustomerDataSync(reviewsSyncQueue, 'reviews', updated);
      showActionFeedback(synced ? 'Review saved and synced.' : 'Review saved on this device.');
    } catch (error) {
      if (get().reviews === updated) set({ reviews: previous });
      throw error;
    }
    return newReview;
  },

  getAddresses: () => get().addresses,

  getReviewsForProduct: (productId) =>
    get().reviews.filter((r) => r.productId === productId),
}));
