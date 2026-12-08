import { create } from 'zustand';

import { getLoyaltyBalance } from '@/lib/backendAPI';

export const POINTS_PER_100_RS = 1;
export const POINTS_TO_RUPEE = 10; // 10 points = Rs 1
export const MIN_REDEEM_POINTS = 100;
export const MAX_REDEEM_ORDER_PERCENT = 0.3;

export const useLoyaltyStore = create((set, get) => ({
  accounts: {},

  hydrateFromSupabase: async (userId) => {
    if (!userId) return;
    try {
      const account = await getLoyaltyBalance();
      set((state) => ({ accounts: { ...state.accounts, [userId]: { points: account.points, transactions: account.transactions || [] } } }));
    } catch (error) {
      console.error('Loyalty balance could not be loaded from Supabase:', error);
    }
  },

  resetForLogout: () => set({ accounts: {} }),

  getPoints: (userId) => get().accounts[userId]?.points ?? 0,

  getTransactions: (userId) => get().accounts[userId]?.transactions ?? [],

  calculateEarnPoints: (orderTotal) => Math.floor(orderTotal / 100) * POINTS_PER_100_RS,

  pointsToRupees: (points) => Math.floor(points / POINTS_TO_RUPEE),

  rupeesToPoints: (rupees) => rupees * POINTS_TO_RUPEE,

  maxRedeemablePoints: (userId, subtotal) => {
    const balance = get().getPoints(userId);
    const maxByOrder = Math.floor((subtotal * MAX_REDEEM_ORDER_PERCENT) * POINTS_TO_RUPEE);
    return Math.max(0, Math.min(balance, maxByOrder));
  },
}));
