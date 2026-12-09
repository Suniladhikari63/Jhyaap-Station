import { create } from 'zustand';
import { updateCustomerProfile } from '@/lib/backendAPI';
import {
  clearCustomerCredentials,
  CUSTOMER_ACCESS_TOKEN_KEY,
  CUSTOMER_SESSION_KEY,
  getCustomerAccessToken,
} from '@/lib/customerAuthSession';

function loadSession() {
  try {
    if (!getCustomerAccessToken()) return null;
    const session = JSON.parse(localStorage.getItem(CUSTOMER_SESSION_KEY) || 'null');
    return session?.user || null;
  } catch {
    return null;
  }
}

function saveSession(user) {
  localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify({ user, loggedInAt: new Date().toISOString() }));
}

export const useAuthStore = create((set, get) => ({
  user: loadSession(),
  isAuthenticated: Boolean(getCustomerAccessToken()),
  sessionExpired: false,

  setBackendSession: (customer, accessToken, authMethod = 'phone') => {
    const user = {
      id: customer.id,
      phone: customer.phone_number,
      email: customer.email || '',
      name: customer.name || 'Customer',
      phoneVerified: authMethod === 'phone',
      authMethod,
    };
    localStorage.setItem(CUSTOMER_ACCESS_TOKEN_KEY, accessToken);
    saveSession(user);
    set({ user, isAuthenticated: true, sessionExpired: false });
    return user;
  },

  logout: (sessionExpired = false) => {
    clearCustomerCredentials();
    set({ user: null, isAuthenticated: false, sessionExpired });
  },
  clearSessionExpired: () => set({ sessionExpired: false }),

  updateProfile: async (updates) => {
    const current = get().user;
    if (!current) return null;
    if (updates.phone !== undefined) {
      throw new Error('Phone number changes require identity verification. Contact support to update your verified number.');
    }
    const saved = await updateCustomerProfile(current.id, updates, getCustomerAccessToken());
    const user = {
      ...current,
      name: saved.name || current.name,
      phone: saved.phone_number || current.phone,
      email: saved.email || '',
    };
    saveSession(user);
    set({ user });
    return user;
  },
}));
