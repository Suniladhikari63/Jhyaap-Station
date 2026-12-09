import { useEffect, useRef, useState, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Edit2,
  LogOut,
  Menu,
  MapPin,
  Package,
  Phone,
  User,
  Wallet,
  Headphones,
  CircleHelp,
  MessageCircle,
  Truck,
  Award,
  Sparkles,
  Check,
  X,
  Bell,
  Star,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useAuth } from '@/contexts/AuthContext';
import { useCustomerStore } from '@/store/customerStore';
import { showActionFeedback } from '../../../../shared/actionFeedback.js';
import { useOrdersStore } from '@/store/ordersStore';
import { useAppStore } from '@/store/appStore';
import { useThemeStore } from '@/store/themeStore';
import { useLoyaltyStore, POINTS_TO_RUPEE, POINTS_PER_100_RS } from '@/store/loyaltyStore';
import { requestOtp, verifyOtp } from '@/lib/jhyaapAuthAPI';
import { getBackendCustomerOrders, getDeliveryRating, submitDeliveryRating, changeCustomerPassword, deleteCustomerAccount, cancelOrder } from '@/lib/backendAPI';
import { getCustomerAppData, putCustomerAppData } from '@/lib/customerDataAPI';
import { whatsappLinks } from '@/lib/whatsapp';

const DEFAULT_NOTIFICATION_PREFERENCES = { sms: true, whatsapp: true, email: false };

function readNotificationPreferences(userId) {
  if (!userId) return DEFAULT_NOTIFICATION_PREFERENCES;
  try {
    const saved = localStorage.getItem(`jhyaap_notification_preferences_${userId}`);
    return saved ? { ...DEFAULT_NOTIFICATION_PREFERENCES, ...JSON.parse(saved) } : DEFAULT_NOTIFICATION_PREFERENCES;
  } catch (error) {
    console.error('Notification preferences could not be loaded:', error);
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

function DeliveryRatingForm({ order, user, isLight }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getDeliveryRating(order.id).then((result) => {
      if (!active || !result?.rating) return;
      setRating(result.rating);
      setReview(result.review || '');
      setSaved(true);
    }).catch(() => {});
    return () => { active = false; };
  }, [order.id]);

  const saveRating = async () => {
    if (!rating || saving) return;
    setSaving(true);
    try {
      await submitDeliveryRating(order.id, user.id, rating, review);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`mt-2 rounded-2xl border p-3 md:p-4 ${isLight ? 'bg-white border-gray-200' : 'bg-[#141414] border-white/10'}`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className={`text-xs md:text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{saved ? 'Your service rating' : 'Rate your delivery'}</p>
          <p className={`mt-1 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Share your experience with the rider.</p>
        </div>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Delivery rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button key={value} type="button" onClick={() => setRating(value)} aria-label={`${value} star${value > 1 ? 's' : ''}`} className="rounded p-1 transition-transform hover:scale-110">
              <Star className={`h-5 w-5 ${value <= rating ? 'fill-[#C9A84C] text-[#C9A84C]' : isLight ? 'text-gray-300' : 'text-gray-600'}`} />
            </button>
          ))}
        </div>
      </div>
      {!saved && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input value={review} onChange={(event) => setReview(event.target.value)} placeholder="Optional comment" maxLength={1000} className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#C9A84C] ${isLight ? 'bg-gray-50 border-gray-200 text-gray-900' : 'bg-black/30 border-white/10 text-white'}`} />
          <button type="button" disabled={!rating || saving} onClick={saveRating} className="rounded-xl bg-[#C9A84C] px-4 py-2 text-xs font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Saving...' : 'Submit rating'}</button>
        </div>
      )}
    </div>
  );
}
export default function CustomerDashboardPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const { user: authUser, isAuthenticated: authIsAuthenticated, logout: authLogout } = useAuth();
  const { user: storeUser, isAuthenticated: storeIsAuthenticated, logout: storeLogout, updateProfile } = useAuthStore();
  
  // Use auth user if available, otherwise use store user
  const user = authUser || storeUser;
  const isAuthenticated = authIsAuthenticated || storeIsAuthenticated;
  const logout = () => {
    authLogout();
    storeLogout();
  };
  
  const { addresses, deleteAddress } = useCustomerStore();
  const { getOrders, selectOrder, hydrateOrders } = useOrdersStore();
  const { setPage } = useAppStore();
  const { getPoints, getTransactions, pointsToRupees } = useLoyaltyStore();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileSectionsOpen, setMobileSectionsOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(user?.name || '');

  const [editingPhone, setEditingPhone] = useState(false);
  const [newPhone, setNewPhone] = useState(user?.phone || '');

  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState(user?.email || '');

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwError, setPwError] = useState(null);
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const [notificationPreferences, setNotificationPreferences] = useState(() => readNotificationPreferences(user?.id));
  const [preferencesUserId, setPreferencesUserId] = useState(user?.id);
  const ordersRefreshRef = useRef(null);
  const hiddenOrderIdsRef = useRef(new Set());
  const [clearHistoryLoading, setClearHistoryLoading] = useState(false);

  useEffect(() => {
    hiddenOrderIdsRef.current = new Set();
    setPreferencesUserId(user?.id);
    setNotificationPreferences(readNotificationPreferences(user?.id));
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || preferencesUserId !== user.id) return;
    try {
      localStorage.setItem(`jhyaap_notification_preferences_${user.id}`, JSON.stringify(notificationPreferences));
    } catch (error) {
      console.error('Notification preferences could not be saved:', error);
    }
  }, [notificationPreferences, preferencesUserId, user?.id]);

  const fetchOrders = useCallback(() => {
    if (!user?.id || ordersRefreshRef.current) return ordersRefreshRef.current;
    const refresh = Promise.all([
      getBackendCustomerOrders(user.id),
      getCustomerAppData('hidden_order_ids'),
    ])
      .then(([remoteOrders, savedHiddenOrderIds]) => {
        if (!Array.isArray(remoteOrders)) return;
        const hiddenOrderIds = new Set([
          ...(Array.isArray(savedHiddenOrderIds?.data) ? savedHiddenOrderIds.data : []),
          ...hiddenOrderIdsRef.current,
        ].map((orderId) => String(orderId)));
        hiddenOrderIdsRef.current = hiddenOrderIds;
        hydrateOrders(remoteOrders.filter((order) => !hiddenOrderIds.has(String(order.id))).map((order) => ({
          ...order,
          items: Array.isArray(order.items) ? order.items : [],
          subtotal: Number(order.subtotal || 0),
          discountAmount: Number(order.discount_amount || 0),
          deliveryFee: Number(order.delivery_fee || 0),
          tax: Number(order.tax || 0),
          total: Number(order.total || 0),
          paymentMethod: order.payment_method || 'N/A',
          paymentStatus: order.payment_status || 'pending',
          alternativePhone: order.alternative_phone || order.alternativePhone || null,
          deliveryAddress: order.delivery_address || '',
          status: order.status === 'pending' ? 'placed' : order.status,
          orderNumber: order.order_number || order.orderNumber,
          customerPhone: order.customer_phone || order.customerPhone,
          userId: order.customer_id,
          createdAt: order.created_at,
          updatedAt: order.updated_at,
          address: {
            label: 'Delivery address',
            area: order.delivery_address || 'Kathmandu',
            street: order.delivery_address || '',
            locationUrl: order.delivery_location_url || '',
          },
          destinationCoords: null,
          deliveryRider: null,
        })));
      })
      .catch((error) => {
        console.error('Customer orders could not be refreshed:', error);
        showActionFeedback(error.message || 'Orders could not be synced.', 'error');
      });
    ordersRefreshRef.current = refresh;
    return refresh.finally(() => {
      if (ordersRefreshRef.current === refresh) ordersRefreshRef.current = null;
    });
  }, [user?.id, hydrateOrders]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Refresh orders when page becomes visible (e.g., after placing order)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !ordersRefreshRef.current) {
        fetchOrders();
      }
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !ordersRefreshRef.current) fetchOrders();
    }, 15000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchOrders]);
  // Logged-out users go straight to the sign-in screen — no two-card chooser.
  useEffect(() => {
    if (!user) {
      setPage('login');
    }
  }, [user, setPage]);

  // Close whichever modal is open on Escape.
  useEffect(() => {
    if (!passwordModalOpen && !confirmDeleteOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPasswordModalOpen(false);
        setConfirmDeleteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [passwordModalOpen, confirmDeleteOpen]);

  const handleSaveEmail = async () => {
    if (newEmail.trim()) {
      try {
        await updateProfile({ email: newEmail.trim() });
        setEditingEmail(false);
        showActionFeedback('Email updated and synced.');
      } catch (error) {
        showActionFeedback(error.message || 'Could not update email.', 'error');
      }
    }
  };

  const handleOpenPasswordModal = () => {
    setPwCurrent('');
    setPwNew('');
    setPwConfirm('');
    setPwError(null);
    setPwSuccess(false);
    setPasswordModalOpen(true);
  };

  const handleClosePasswordModal = () => {
    setPasswordModalOpen(false);
  };

  const handleUpdatePassword = async () => {
    setPwError(null);

    if (!pwCurrent) {
      setPwError('Enter your current password.');
      return;
    }
    if (pwNew.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (pwNew !== pwConfirm) {
      setPwError('New passwords don\u2019t match.');
      return;
    }

    setPwLoading(true);
    try {
      const token = localStorage.getItem('jhyaap_access_token');
      if (!token || !user?.id) throw new Error('Please sign in again before changing your password.');
      await changeCustomerPassword(user.id, pwCurrent, pwNew, token);
    } catch (error) {
      setPwLoading(false);
      setPwError(error.message || 'Unable to update password.');
      return;
    }
    setPwLoading(false);

    setPwSuccess(true);
    setPwCurrent('');
    setPwNew('');
    setPwConfirm('');
    setTimeout(() => {
      setPasswordModalOpen(false);
      setPwSuccess(false);
    }, 1200);
  };

  const orders = getOrders();
  const loyaltyPoints = getPoints(user?.id ?? '');
  const loyaltyValue = pointsToRupees(loyaltyPoints);
  const loyaltyHistory = getTransactions(user?.id ?? '');
  const earnedTransactions = loyaltyHistory.filter((transaction) =>
    transaction.points > 0 && !/redeem|spend|deduct/i.test(`${transaction.type || ''} ${transaction.description || ''}`)
  );
  const accountSections = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'My Orders', icon: Package },
    { id: 'loyalty', label: 'Royalty Points', icon: Award },
    { id: 'addresses', label: 'Addresses', icon: MapPin },
    { id: 'profile-settings', label: 'Profile Settings', icon: User },
    { id: 'help', label: 'Help & Support', icon: Headphones },
  ];

  const handleLogout = () => {
    logout();
    setMobileSectionsOpen(false);
    setPage('home');
  };

  const selectAccountSection = (sectionId) => {
    setActiveTab(sectionId);
    setMobileSectionsOpen(false);
  };

  const handleTrackLatestOrder = () => {
    if (orders.length > 0) {
      selectOrder(orders[orders.length - 1].id);
      setPage('order-tracking');
      return;
    }
    setActiveTab('orders');
  };

  const openLiveChat = () => {
    window.dispatchEvent(new CustomEvent('jhyaap:open-live-chat'));
  };

  const handleSaveName = async () => {
    if (newName.trim()) {
      try {
        await updateProfile({ name: newName.trim() });
        setEditingName(false);
        showActionFeedback('Name updated and synced.');
      } catch (error) {
        showActionFeedback(error.message || 'Could not update name.', 'error');
      }
    }
  };

  const handleSavePhone = async () => {
    if (newPhone.trim()) {
      try {
        await updateProfile({ phone: newPhone.trim() });
        setEditingPhone(false);
        showActionFeedback('Phone number updated and synced.');
      } catch (error) {
        showActionFeedback(error.message || 'Could not update phone number.', 'error');
      }
    }
  };

  const handleDeleteAddress = async (addressId) => {
    try {
      await deleteAddress(addressId);
    } catch (error) {
      showActionFeedback(error.message || 'Could not sync address deletion.', 'error');
    }
  };

  if (!user) {
    // Brief flash before the redirect effect fires; avoid rendering the old
    // two-card chooser entirely.
    return null;
  }

  return (
    <div className={`min-h-screen transition-colors duration-500 ${isLight ? 'bg-gray-50 text-gray-900' : 'bg-[#0A0A0A] text-[#F5ECD7]'}`}>
      <div className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6 md:py-8 lg:px-8">
        <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)] md:items-start lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-6">
          <aside className={`hidden overflow-hidden rounded-2xl border md:block ${isLight ? 'border-gray-200 bg-white shadow-sm' : 'border-white/10 bg-[#111111]'}`}>
            <div className="hidden border-b border-inherit p-5 md:block">
              <button onClick={() => setPage('home')} className={`mb-5 inline-flex items-center gap-2 text-sm transition-colors ${isLight ? 'text-gray-500 hover:text-gold-primary' : 'text-[#888888] hover:text-[#C9A84C]'}`}>
                <ChevronLeft className="h-4 w-4" /> Back to store
              </button>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#C9A84C] text-xl font-bold text-black">{user.name?.[0]?.toUpperCase() || 'U'}</div>
                <div className="min-w-0">
                  <p className={`truncate font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{user.name}</p>
                  <p className={`truncate text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{user.phone || user.email}</p>
                </div>
              </div>
            </div>
            <nav aria-label="Account sections" className="flex flex-col gap-1 p-2 md:p-3">
              {accountSections.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectAccountSection(id)}
                  aria-current={activeTab === id ? 'page' : undefined}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors lg:px-3 lg:text-sm ${
                    activeTab === id
                      ? 'bg-[#C9A84C]/15 text-[#C9A84C]'
                      : isLight ? 'text-gray-600 hover:bg-gray-50' : 'text-[#B9B9B9] hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" /> {label}
                </button>
              ))}
            </nav>
            <button onClick={handleLogout} className={`hidden w-full items-center gap-2 border-t border-inherit px-5 py-4 text-sm font-medium md:flex ${isLight ? 'text-red-600 hover:bg-red-50' : 'text-red-300 hover:bg-red-500/10'}`}>
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </aside>

          <main className="min-w-0">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#C9A84C]">My account</p>
                <h1 className={`text-xl font-bold md:text-2xl ${isLight ? 'text-gray-900' : 'text-white'}`}>
                  {accountSections.find((section) => section.id === activeTab)?.label}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setMobileSectionsOpen(true)}
                aria-expanded={mobileSectionsOpen}
                aria-controls="customer-mobile-sections"
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border md:hidden ${isLight ? 'border-gray-200 bg-white text-gray-700' : 'border-white/10 bg-[#111111] text-[#F5ECD7]'}`}
                aria-label="Open account sections"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
            {mobileSectionsOpen && (
              <div className="fixed inset-0 z-[1200] md:hidden">
                <button
                  type="button"
                  aria-label="Close account sections"
                  onClick={() => setMobileSectionsOpen(false)}
                  className="absolute inset-0 h-full w-full bg-black/60"
                />
                <aside
                  id="customer-mobile-sections"
                  aria-label="Account sections"
                  className={`absolute inset-y-0 left-0 flex w-[min(82vw,300px)] flex-col border-r shadow-2xl ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#111111]'}`}
                >
                  <div className={`flex items-center justify-between border-b p-4 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C9A84C] font-bold text-black">{user.name?.[0]?.toUpperCase() || 'U'}</div>
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{user.name}</p>
                        <p className={`truncate text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{user.phone || user.email}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSectionsOpen(false)}
                      aria-label="Close account sections"
                      className={`rounded-lg p-2 ${isLight ? 'text-gray-500 hover:bg-gray-100' : 'text-gray-400 hover:bg-white/5'}`}
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setMobileSectionsOpen(false); setPage('home'); }}
                    className={`flex items-center gap-3 border-b px-4 py-3 text-left text-sm font-semibold ${isLight ? 'border-gray-200 text-gray-600' : 'border-white/10 text-[#B9B9B9]'}`}
                  >
                    <ChevronLeft className="h-4 w-4" /> Back to store
                  </button>
                  <nav aria-label="Account sections" className="flex flex-col gap-1 p-3">
                    {accountSections.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => selectAccountSection(id)}
                        aria-current={activeTab === id ? 'page' : undefined}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                          activeTab === id
                            ? 'bg-[#C9A84C]/15 text-[#C9A84C]'
                            : isLight ? 'text-gray-600 hover:bg-gray-50' : 'text-[#B9B9B9] hover:bg-white/5'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" /> {label}
                      </button>
                    ))}
                  </nav>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={`mt-auto flex min-h-12 items-center gap-3 border-t px-4 text-sm font-semibold ${isLight ? 'border-gray-200 text-red-600' : 'border-white/10 text-red-300'}`}
                  >
                    <LogOut className="h-4 w-4" /> Logout
                  </button>
                </aside>
              </div>
            )}
        <div className="mt-4 md:mt-6">
          {passwordModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm transition-opacity"
              onClick={handleClosePasswordModal}
            >
              <div
                className={`w-full max-w-md rounded-2xl border p-4 md:p-6 shadow-2xl transition-all ${isLight ? 'bg-white border-gray-100' : 'bg-[#141414] border-white/10'}`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-2 md:gap-3">
                  <div>
                    <p className="text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#C9A84C]">Change password</p>
                    <p className={`mt-1.5 md:mt-2 text-xs md:text-sm ${isLight ? 'text-gray-600' : 'text-[#DDDDDD]'}`}>Update your account password for security.</p>
                  </div>
                  <button
                    onClick={handleClosePasswordModal}
                    className={`rounded-lg p-1.5 md:p-2 transition-colors ${isLight ? 'text-gray-500 hover:bg-gray-100' : 'text-[#888888] hover:bg-white/5'}`}
                    aria-label="Close password modal"
                  >
                    <X className="h-3.5 w-3.5 md:h-4 md:w-4" />
                  </button>
                </div>

                {pwSuccess ? (
                  <div className="mt-4 md:mt-5 flex items-center gap-2 rounded-xl border border-green-500/30 bg-green-500/10 px-3 md:px-4 py-2 md:py-3 text-xs md:text-sm text-green-500 font-medium">
                    <Check className="h-3.5 w-3.5 md:h-4 md:w-4" />
                    Password updated.
                  </div>
                ) : (
                  <div className="mt-4 md:mt-5 space-y-3 md:space-y-4">
                    {pwError && (
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 md:px-4 py-2 md:py-3 text-xs md:text-sm text-red-500 font-medium">
                        {pwError}
                      </div>
                    )}

                    <div>
                      <p className={`mb-1.5 md:mb-2 text-[10px] md:text-xs font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Current password</p>
                      <div className="relative">
                        <input
                          type={showCurrentPassword ? 'text' : 'password'}
                          value={pwCurrent}
                          onChange={(e) => setPwCurrent(e.target.value)}
                          className={`w-full rounded-xl border px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A84C] transition-colors ${isLight ? 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:bg-white' : 'bg-black/50 border-white/10 text-white placeholder-gray-500 focus:bg-black/70'}`}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-500 hover:text-gray-700' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                          {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <p className={`mb-1.5 md:mb-2 text-[10px] md:text-xs font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>New password</p>
                      <div className="relative">
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          value={pwNew}
                          onChange={(e) => setPwNew(e.target.value)}
                          placeholder="At least 8 characters"
                          className={`w-full rounded-xl border px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A84C] transition-colors ${isLight ? 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:bg-white' : 'bg-black/50 border-white/10 text-white placeholder-gray-500 focus:bg-black/70'}`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-500 hover:text-gray-700' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                          {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <p className={`mb-1.5 md:mb-2 text-[10px] md:text-xs font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Confirm new password</p>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={pwConfirm}
                          onChange={(e) => setPwConfirm(e.target.value)}
                          className={`w-full rounded-xl border px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A84C] transition-colors ${isLight ? 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:bg-white' : 'bg-black/50 border-white/10 text-white placeholder-gray-500 focus:bg-black/70'}`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-500 hover:text-gray-700' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                          {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={handleUpdatePassword}
                        disabled={pwLoading}
                        className="btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-50 text-xs md:text-sm"
                      >
                        {pwLoading ? 'Updating...' : 'Update Password'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {confirmDeleteOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm transition-opacity"
              onClick={() => setConfirmDeleteOpen(false)}
            >
              <div
                className={`w-full max-w-md rounded-2xl border p-4 md:p-6 shadow-2xl transition-all ${isLight ? 'bg-white border-red-100' : 'bg-[#141414] border-red-500/10'}`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-2 md:gap-3">
                  <div>
                    <p className="text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#E54545]">Delete account</p>
                    <p className="mt-1.5 md:mt-2 text-xs md:text-sm text-[#E54545]">
                      Permanently remove your account and data.
                    </p>
                  </div>
                  <button
                    onClick={() => setConfirmDeleteOpen(false)}
                    className={`rounded-lg p-1.5 md:p-2 transition-colors ${isLight ? 'text-gray-500 hover:bg-gray-100' : 'text-[#888888] hover:bg-white/5'}`}
                    aria-label="Close delete confirmation"
                  >
                    <X className="h-3.5 w-3.5 md:h-4 md:w-4" />
                  </button>
                </div>

                <div className="mt-4 md:mt-5 flex flex-col gap-2 md:gap-3">
                  <div className={`rounded-xl p-2 md:p-3 text-[10px] md:text-xs font-medium ${isLight ? 'bg-red-50 text-red-600' : 'bg-red-500/10 text-red-300'}`}>
                    This action cannot be undone.
                  </div>                  <p className="text-xs text-red-400">Your personal data will be removed; order history may be retained for accounting.</p>
                  {deleteError && <p className="text-xs text-red-400">{deleteError}</p>}

                  <div className="flex gap-2">
                    <button
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="btn-secondary flex-1 text-xs md:text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={deleteLoading}
                      onClick={async () => {
                        setDeleteLoading(true);
                        setDeleteError(null);
                        try {
                          const token = localStorage.getItem('jhyaap_access_token');
                          await deleteCustomerAccount(user.id, token);
                          logout();
                          window.location.href = '/';
                        } catch (error) {
                          setDeleteError(error.message || 'Unable to delete your account.');
                        } finally {
                          setDeleteLoading(false);
                        }
                      }}
                      className="flex-1 rounded-[6px] bg-[#E54545] px-[20px] md:px-[28px] py-[10px] md:py-[12px] font-bold text-white transition-colors duration-200 hover:bg-[#E54545]/90 active:scale-[0.98] text-xs md:text-sm disabled:opacity-50"
                    >
                      {deleteLoading ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <div className="space-y-4">
              <section className="grid grid-cols-3 gap-1.5 sm:gap-3">
                {[
                  { label: 'Total orders', value: orders.length, icon: Package },
                  { label: 'Royalty points', value: loyaltyPoints, icon: Award },
                  { label: 'Points value', value: `Rs ${loyaltyValue}`, icon: Wallet },
                ].map(({ label, value, icon: Icon }) => (
                  <div key={label} className={`min-w-0 rounded-xl border p-2 sm:rounded-2xl sm:p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#141414]'}`}>
                    <Icon className="mb-1.5 h-4 w-4 text-[#C9A84C] sm:mb-3 sm:h-5 sm:w-5" />
                    <div className="min-w-0">
                      <p className={`truncate text-xs font-bold min-[380px]:text-sm sm:text-xl ${isLight ? 'text-gray-900' : 'text-white'}`}>{value}</p>
                      <p className={`mt-0.5 text-[9px] leading-tight min-[380px]:text-[10px] sm:mt-1 sm:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{label}</p>
                    </div>
                  </div>
                ))}
              </section>
              <section className={`rounded-2xl border p-3 sm:p-4 md:p-5 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#141414]'}`}>
                <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
                  <h2 className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Recent orders</h2>
                  <button onClick={() => setActiveTab('orders')} className="text-xs font-semibold text-[#C9A84C]">View all</button>
                </div>
                {orders.length === 0 ? (
                  <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Your orders will appear here after checkout.</p>
                ) : (
                  <div className="space-y-2">
                    {[...orders].slice(-3).reverse().map((order) => (
                      <div key={order.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 ${isLight ? 'bg-gray-50' : 'bg-white/[0.03]'}`}>
                        <div>
                          <p className={`text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Order #{order.order_number || order.id}</p>
                          <p className={`text-xs capitalize ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{order.status || 'Processing'}</p>
                        </div>
                        <p className={`text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {order.total_amount ?? order.total ?? 0}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'profile-settings' && (
            <div className="grid gap-4 lg:grid-cols-2">

              <div className={`rounded-2xl border p-4 md:p-5 transition-colors ${isLight ? 'bg-white border-gray-200' : 'bg-[#1A1A1A] border-white/10'}`}>
                <p className="mb-2 md:mb-3 text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#C9A84C]">Profile details</p>
                <div className="space-y-3 md:space-y-4">
                  <div>
                    <p className={`mb-1.5 md:mb-2 text-[10px] md:text-xs font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Name</p>
                    {editingName ? (
                      <div className="flex gap-2">
                        <input
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          className="input-field flex-1"
                          autoFocus
                        />
                        <button
                          onClick={handleSaveName}
                          className="rounded-xl bg-[#C9A84C] px-3 py-2 font-bold text-black transition-colors hover:bg-[#E5B860]"
                          aria-label="Save name"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingName(false);
                            setNewName(user.name);
                          }}
                          className={`rounded-xl border px-3 py-2 transition-colors ${isLight ? 'border-gray-200 bg-gray-100 text-gray-700 hover:bg-gray-200' : 'border-white/10 bg-white/5 text-white hover:bg-white/10'}`}
                          aria-label="Cancel name edit"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className={`flex items-center justify-between rounded-xl p-3 md:p-4 transition-colors ${isLight ? 'bg-gray-50' : 'bg-[#0A0A0A]/50'}`}>
                        <p className={`font-medium text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>{user.name}</p>
                        <button
                          onClick={() => setEditingName(true)}
                          className={`rounded-lg p-2 transition-colors hover:text-[#C9A84C] ${isLight ? 'text-gray-400 hover:bg-gray-100' : 'text-night-300 hover:bg-white/5'}`}
                          aria-label="Edit name"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className={`rounded-xl p-3 md:p-4 transition-colors ${isLight ? 'bg-gray-50' : 'bg-[#0A0A0A]/50'}`}>
                    <p className={`mb-1 text-[10px] md:text-xs font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Phone</p>
                    {editingPhone ? (
                      <div className="flex gap-2">
                        <div className="flex items-center gap-2 flex-1">
                          <span className={`text-sm md:text-base font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>+977</span>
                          <input
                            value={newPhone}
                            onChange={(e) => setNewPhone(e.target.value)}
                            className="input-field flex-1"
                            autoFocus
                            placeholder="98XXXXXXXX"
                          />
                        </div>
                        <button
                          onClick={handleSavePhone}
                          className="rounded-xl bg-[#C9A84C] px-3 py-2 font-bold text-black transition-colors hover:bg-[#E5B860]"
                          aria-label="Save phone"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingPhone(false);
                            setNewPhone(user.phone);
                          }}
                          className={`rounded-xl border px-3 py-2 transition-colors ${isLight ? 'border-gray-200 bg-gray-100 text-gray-700 hover:bg-gray-200' : 'border-white/10 bg-white/5 text-white hover:bg-white/10'}`}
                          aria-label="Cancel phone edit"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                          <p className={`flex items-center gap-1.5 md:gap-2 font-medium text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>
                            <Phone className="h-3.5 w-3.5 md:h-4 md:w-4 text-[#C9A84C]" />
                            +977 {user.phone}
                          </p>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#4ADE80]/10 px-1.5 md:px-2 py-0.5 text-[9px] md:text-xs font-semibold text-[#4ADE80]">
                            <Check className="h-3 w-3 md:h-3.5 md:w-3.5" /> Verified
                          </span>
                        </div>
                        <button
                          onClick={() => setEditingPhone(true)}
                          className={`rounded-lg p-2 transition-colors hover:text-[#C9A84C] ${isLight ? 'text-gray-400 hover:bg-gray-100' : 'text-night-300 hover:bg-white/5'}`}
                          aria-label="Edit phone"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className={`rounded-xl p-3 md:p-4 transition-colors ${isLight ? 'bg-gray-50' : 'bg-[#0A0A0A]/50'}`}>
                    <p className={`mb-1 text-[10px] md:text-xs font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Email</p>

                    {editingEmail ? (
                      <div className="flex gap-2">
                        <input
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          className="input-field flex-1"
                          autoFocus
                        />
                        <button
                          onClick={handleSaveEmail}
                          className="rounded-xl bg-[#C9A84C] px-3 py-2 font-bold text-black transition-colors hover:bg-[#E5B860]"
                          aria-label="Save email"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingEmail(false);
                            setNewEmail(user.email);
                          }}
                          className={`rounded-xl border px-3 py-2 transition-colors ${isLight ? 'border-gray-200 bg-gray-100 text-gray-700 hover:bg-gray-200' : 'border-white/10 bg-white/5 text-white hover:bg-white/10'}`}
                          aria-label="Cancel email edit"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : user.email ? (
                      <div className="flex items-start justify-between gap-3">
                        <p className={`font-medium break-all ${isLight ? 'text-gray-900' : 'text-white'}`}>{user.email}</p>
                        <button
                          onClick={() => setEditingEmail(true)}
                          className={`rounded-lg p-2 transition-colors hover:text-[#C9A84C] ${isLight ? 'text-gray-400 hover:bg-gray-100' : 'text-night-300 hover:bg-white/5'}`}
                          aria-label="Edit email"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-medium text-[#555555] italic">Not added</p>
                        <button
                          onClick={() => setEditingEmail(true)}
                          className="font-semibold text-[#C9A84C] hover:underline"
                        >
                          + Add email
                        </button>
                      </div>
                    )}
                  </div>

                  <div className={`rounded-xl p-3 md:p-4 transition-colors ${isLight ? 'bg-gray-50' : 'bg-[#0A0A0A]/50'}`}>
                    <p className={`mb-1 text-[10px] md:text-xs font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Password</p>
                    <div className="flex items-center justify-between gap-3">
                      <p className={`font-medium tracking-widest ${isLight ? 'text-gray-900' : 'text-white'}`}>••••••••</p>
                      <button
                        onClick={handleOpenPasswordModal}
                        className="font-semibold text-[#C9A84C] hover:underline"
                      >
                        Change password
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`rounded-2xl border p-4 md:p-5 transition-colors ${isLight ? 'bg-white border-gray-200' : 'bg-[#1A1A1A] border-white/10'}`}>
                <p className="mb-2 md:mb-3 text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#C9A84C]">Account tools</p>
                <div className="space-y-2 md:space-y-3">
                  <button onClick={() => setActiveTab('orders')} className={`w-full rounded-xl p-3 md:p-4 text-left transition-colors ${isLight ? 'bg-gray-50 hover:bg-gray-100' : 'bg-[#0A0A0A]/50 hover:bg-white/5'}`}>
                    <p className={`font-semibold text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>View orders</p>
                    <p className={`mt-0.5 md:mt-1 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Track recent purchases and delivery progress.</p>
                  </button>
                  <button onClick={() => setActiveTab('addresses')} className={`w-full rounded-xl p-3 md:p-4 text-left transition-colors ${isLight ? 'bg-gray-50 hover:bg-gray-100' : 'bg-[#0A0A0A]/50 hover:bg-white/5'}`}>
                    <p className={`font-semibold text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>Manage addresses</p>
                    <p className={`mt-0.5 md:mt-1 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Review your saved delivery locations.</p>
                  </button>

                  <button
                    onClick={handleOpenPasswordModal}
                    className={`w-full rounded-xl p-3 md:p-4 text-left transition-colors ${isLight ? 'bg-gray-50 hover:bg-gray-100' : 'bg-[#0A0A0A]/50 hover:bg-white/5'}`}
                  >
                    <p className={`font-semibold text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>Change password</p>
                    <p className={`mt-0.5 md:mt-1 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Update your account password for security.</p>
                  </button>

                  <div className={`rounded-xl border p-3 md:p-4 transition-colors ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-white/5 border-white/5'}`}>
                    <div className="flex items-center gap-1.5 md:gap-2">
                      <Bell className="h-3.5 w-3.5 md:h-4 md:w-4 text-[#C9A84C]" />
                      <p className={`font-semibold text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>Notification preferences</p>
                    </div>
                    <p className={`mt-0.5 md:mt-1 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Choose how you'd like order updates sent.</p>

                    <div className="mt-2 md:mt-3 space-y-1.5 md:space-y-2">
                      {[
                        { key: 'sms', label: 'SMS', value: notificationPreferences.sms },
                        { key: 'whatsapp', label: 'WhatsApp', value: notificationPreferences.whatsapp },
                        { key: 'email', label: 'Email', value: notificationPreferences.email },
                      ].map((t) => (
                        <div key={t.key} className={`flex items-center justify-between rounded-lg px-2.5 md:px-3 py-1.5 md:py-2 transition-colors ${isLight ? 'bg-white shadow-sm border border-gray-100' : 'bg-[#0A0A0A]/30'}`}>
                          <span className={`text-xs md:text-sm font-medium ${isLight ? 'text-gray-700' : 'text-white'}`}>{t.label}</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={t.value}
                            aria-label={`Toggle ${t.label} notifications`}
                            onClick={() => setNotificationPreferences((current) => ({ ...current, [t.key]: !current[t.key] }))}
                            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                              t.value ? 'bg-[#C9A84C]' : 'bg-night-700'
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                                t.value ? 'translate-x-[22px]' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="w-full rounded-xl bg-[#0A0A0A]/50 p-3 md:p-4 text-left hover:bg-white/5"
                  >
                    <p className="font-semibold text-sm md:text-base" style={{ color: '#E54545' }}>Delete account</p>
                    <p className="mt-0.5 md:mt-1 text-[10px] md:text-xs" style={{ color: '#E54545' }}>Permanently remove your account and data.</p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <div className={`rounded-2xl border p-8 md:p-10 text-center transition-colors ${isLight ? 'bg-white border-gray-200' : 'bg-[#0A0A0A] border-white/5'}`}>
                  <Package className="mx-auto mb-2 md:mb-3 h-8 w-8 md:h-10 md:w-10 text-[#888888]" />
                  <p className={`text-sm md:text-base ${isLight ? 'text-gray-500' : 'text-[#DDDDDD]'}`}>No orders yet</p>
                </div>
              ) : (
                <>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className={`text-sm font-semibold ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>
                      {orders.length} {orders.length === 1 ? 'order' : 'orders'}
                    </p>
                    {orders.length > 0 && (
                      <button
                        disabled={clearHistoryLoading}
                        onClick={async () => {
                          if (clearHistoryLoading || !confirm('Clear your order history from this account? Past orders will remain on business records and will not appear here again.')) return;
                          setClearHistoryLoading(true);
                          const existingHiddenOrderIds = hiddenOrderIdsRef.current;
                          const hiddenOrderIds = new Set([
                            ...existingHiddenOrderIds,
                            ...orders.map((order) => String(order.id)),
                          ]);
                          hiddenOrderIdsRef.current = hiddenOrderIds;
                          try {
                            await putCustomerAppData('hidden_order_ids', [...hiddenOrderIds]);
                            const { clearOrders } = useOrdersStore.getState();
                            clearOrders();
                            showActionFeedback('Order history cleared from this account.');
                          } catch (error) {
                            hiddenOrderIdsRef.current = existingHiddenOrderIds;
                            console.error('Customer order history could not be cleared:', error);
                            showActionFeedback(error.message || 'Order history could not be cleared. Please try again.', 'error');
                            void fetchOrders();
                          } finally {
                            setClearHistoryLoading(false);
                          }
                        }}
                        className={`text-xs md:text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${isLight ? 'text-red-600 hover:text-red-700' : 'text-red-400 hover:text-red-300'}`}
                      >
                        {clearHistoryLoading ? 'Clearing...' : 'Clear history'}
                      </button>
                    )}
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className={`flex h-full flex-col rounded-2xl border p-4 text-left transition-colors sm:p-5 ${isLight ? 'bg-white border-gray-200 hover:border-[#C9A84C]' : 'bg-[#0A0A0A] border-white/5 hover:border-[#C9A84C]/40'}`}
                    >
                      <button
                        onClick={() => {
                          selectOrder(order.id);
                          setPage('order-tracking');
                        }}
                        className="w-full text-left"
                      >
                        <div className="flex items-center justify-between gap-2 md:gap-3">
                          <div>
                            <p className={`font-semibold text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>Order No {order.orderNumber || 'Syncing...'}</p>
                            <p className={`mt-0.5 break-all font-mono text-[9px] md:text-[10px] ${isLight ? 'text-gray-400' : 'text-[#666666]'}`}>Order ID {order.id}</p>
                            <p className={`mt-0.5 md:mt-1 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{new Date(order.createdAt).toLocaleDateString()} at {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                          </div>
                          <ChevronRight className="h-4 w-4 md:h-5 md:w-5 text-[#888888]" />
                        </div>
                        <div className="mt-2 md:mt-3 flex flex-wrap items-center justify-between gap-1.5 md:gap-2 text-xs md:text-sm">
                          <span className="rounded-full bg-[#C9A84C]/10 px-2 md:px-3 py-0.5 md:py-1 text-[9px] md:text-xs font-semibold capitalize text-[#C9A84C]">
                            {order.status.replace(/_/g, ' ')}
                          </span>
                          <span className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>NPR {order.total.toLocaleString()}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          selectOrder(order.id);
                          setPage('order-tracking');
                        }}
                        className="mt-3 min-h-11 w-full rounded-xl bg-[#C9A84C] px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-[#E5B860]"
                      >
                        {order.status === 'delivered' ? 'View order tracking' : 'Track order'}
                      </button>
                      {order.status === 'delivered' && (
                        <div className={`mt-4 rounded-xl border p-3 sm:p-4 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-white/[0.03]'}`}>
                          <h3 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Completed order details</h3>
                          <div className="mt-2 divide-y divide-white/10">
                            {order.items.map((item, index) => {
                              const quantity = Number(item.quantity) || 0;
                              const price = Number(item.price) || 0;
                              return (
                                <div key={`${item.product_id || item.id || item.name}-${index}`} className="flex justify-between gap-3 py-2 text-xs">
                                  <div className={isLight ? 'text-gray-700' : 'text-gray-300'}>
                                    <p className="font-medium">{item.name || 'Item'}</p>
                                    <p className={`mt-0.5 ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Qty {quantity} × Rs {price.toLocaleString('en-NP')}</p>
                                  </div>
                                  <p className={`shrink-0 font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {(quantity * price).toLocaleString('en-NP')}</p>
                                </div>
                              );
                            })}
                          </div>
                          <div className={`mt-2 space-y-1.5 border-t pt-3 text-xs ${isLight ? 'border-gray-200 text-gray-600' : 'border-white/10 text-gray-300'}`}>
                            <div className="flex justify-between gap-3"><span>Subtotal</span><span>Rs {order.subtotal.toLocaleString('en-NP')}</span></div>
                            <div className="flex justify-between gap-3"><span>Discount</span><span>- Rs {order.discountAmount.toLocaleString('en-NP')}</span></div>
                            <div className="flex justify-between gap-3"><span>Delivery fee</span><span>Rs {order.deliveryFee.toLocaleString('en-NP')}</span></div>
                            {order.tax > 0 && <div className="flex justify-between gap-3"><span>Tax</span><span>Rs {order.tax.toLocaleString('en-NP')}</span></div>}
                            <div className={`flex justify-between gap-3 border-t pt-2 text-sm font-bold ${isLight ? 'border-gray-200 text-gray-900' : 'border-white/10 text-white'}`}><span>Total paid</span><span>Rs {order.total.toLocaleString('en-NP')}</span></div>
                          </div>
                          <div className={`mt-3 space-y-1 border-t pt-3 text-xs ${isLight ? 'border-gray-200 text-gray-600' : 'border-white/10 text-gray-300'}`}>
                            <p><span className="font-semibold">Delivery address:</span> {order.deliveryAddress || 'N/A'}</p>
                            <p><span className="font-semibold">Payment method:</span> {order.paymentMethod}</p>
                            <p><span className="font-semibold">Payment status:</span> {order.paymentStatus.replace(/_/g, ' ')}</p>
                          </div>
                        </div>
                      )}
                      {(order.status === 'placed' || order.status === 'pending') && (
                        <button
                          onClick={async () => {
                            if (confirm('Are you sure you want to cancel this order?')) {
                              try {
                                await cancelOrder(order.id);
                                // Refresh orders after cancellation
                                fetchOrders();
                              } catch (error) {
                                console.error('Failed to cancel order:', error);
                                alert('Failed to cancel order. Please try again.');
                              }
                            }
                          }}
                          className={`mt-2 w-full rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${isLight ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-red-500/10 text-red-400 hover:bg-red-500/20'}`}
                        >
                          Cancel Order
                        </button>
                      )}
                      {order.status !== 'placed' && order.status !== 'pending' && order.status !== 'cancelled' && order.status !== 'delivered' && (
                        <div className={`mt-2 rounded-xl px-3 py-2 text-[10px] md:text-xs ${isLight ? 'bg-amber-50 text-amber-800' : 'bg-amber-500/10 text-amber-300'}`}>
                          This order is already being processed. Contact support to request cancellation or a refund:
                          <div className="mt-1 flex gap-3 font-semibold">
                            <a href={whatsappLinks.cancelOrder(order.orderNumber || order.id)} target="_blank" rel="noreferrer" className="underline">WhatsApp cancellation/refund</a>
                            {order.customerPhone && <a href={`tel:${order.customerPhone}`} className="underline">Call us</a>}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  </div>
                </>
              )}
            </div>)}

          {activeTab === 'orders' && orders.some((order) => order.status === 'delivered') && (
            <div className="mt-3 space-y-2 md:space-y-3">
              {orders.filter((order) => order.status === 'delivered').map((order) => (
                <DeliveryRatingForm key={'rating-' + order.id} order={order} user={user} isLight={isLight} />
              ))}
            </div>
          )}
          {activeTab === 'loyalty' && (
            <div className="space-y-3 md:space-y-4">
              <div className={`rounded-2xl border p-4 md:p-6 transition-colors ${isLight ? 'bg-gold-primary/5 border-gold-primary/20' : 'bg-gradient-to-r from-[#C9A84C]/10 to-transparent border-[#C9A84C]/20'}`}>
                <p className="text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#C9A84C]">Jhyaap Station Rewards</p>
                <p className={`mt-1.5 md:mt-2 text-2xl md:text-4xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{loyaltyPoints} <span className={`text-sm md:text-lg font-medium ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>points</span></p>
                <p className={`mt-0.5 md:mt-1 text-xs md:text-sm ${isLight ? 'text-gray-600' : 'text-[#DDDDDD]'}`}>Worth Rs {loyaltyValue} at checkout</p>
                <p className={`mt-2 md:mt-4 text-[9px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>
                  Earn {POINTS_PER_100_RS} pt per Rs 100 spent Â· Redeem {POINTS_TO_RUPEE} pts = Rs 1
                </p>
              </div>

              <div className={`rounded-2xl border p-4 md:p-5 transition-colors ${isLight ? 'bg-white border-gray-200' : 'bg-[#1A1A1A] border-white/10'}`}>
                <p className={`mb-1 text-xs md:text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Rewards gained</p>
                <p className={`mb-3 md:mb-4 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Points earned through completed orders.</p>
                {earnedTransactions.length > 0 && (
                  <p className="mb-3 text-xs font-semibold text-[#C9A84C]">
                    Total earned: {earnedTransactions.reduce((total, transaction) => total + Number(transaction.points), 0)} points
                  </p>
                )}
                {earnedTransactions.length === 0 ? (
                  <p className={`text-xs md:text-sm ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Complete a delivery to start earning points.</p>
                ) : (
                  <div className="space-y-2 md:space-y-3">
                    {earnedTransactions.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between rounded-xl bg-[#0A0A0A]/50 px-3 md:px-4 py-2 md:py-3">
                        <div>
                          <p className="text-xs md:text-sm font-medium text-white">{tx.description}</p>
                          <p className="text-[9px] md:text-xs text-[#888888]">{new Date(tx.createdAt).toLocaleString()}</p>
                        </div>
                        <span className="text-xs font-bold text-green-400">+{tx.points}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className={`rounded-2xl border p-4 md:p-5 transition-colors ${isLight ? 'bg-white border-gray-200' : 'bg-[#1A1A1A] border-white/10'}`}>
                <p className={`mb-3 md:mb-4 text-xs md:text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Points activity</p>
                {loyaltyHistory.length === 0 ? (
                  <p className={`text-xs md:text-sm ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>No points activity yet.</p>
                ) : (
                  <div className="space-y-2 md:space-y-3">
                    {loyaltyHistory.map((transaction) => (
                      <div key={transaction.id} className="flex items-center justify-between rounded-xl bg-[#0A0A0A]/50 px-3 md:px-4 py-2 md:py-3">
                        <div>
                          <p className="text-xs md:text-sm font-medium text-white">{transaction.description}</p>
                          <p className="text-[9px] md:text-xs text-[#888888]">{new Date(transaction.createdAt).toLocaleString()}</p>
                        </div>
                        <span className={`text-xs md:text-sm font-bold ${transaction.type === 'earn' ? 'text-green-400' : 'text-neon-rose'}`}>
                          {transaction.type === 'earn' ? '+' : '-'}{transaction.points}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'help' && (
            <section className={`rounded-2xl border p-4 md:p-6 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#141414]'}`}>
              <p className={`mb-4 text-sm ${isLight ? 'text-gray-600' : 'text-[#AAAAAA]'}`}>How can we help you today?</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { label: 'Frequently asked questions', description: 'Find answers to common questions.', icon: CircleHelp, action: () => setPage('faqs') },
                  { label: 'Contact us', description: 'Get in touch with the Jhyaap Station team.', icon: Phone, action: () => setPage('contact') },
                  { label: 'Live chat', description: 'Chat with our virtual support assistant.', icon: MessageCircle, action: openLiveChat },
                  { label: 'Track an order', description: 'Check the latest delivery status.', icon: Truck, action: handleTrackLatestOrder },
                ].map(({ label, description, icon: Icon, action }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={action}
                    className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
                      isLight ? 'border-gray-200 hover:border-[#C9A84C] hover:bg-[#C9A84C]/5' : 'border-white/10 hover:border-[#C9A84C]/50 hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C9A84C]/15 text-[#C9A84C]"><Icon className="h-5 w-5" /></span>
                    <span>
                      <span className={`block text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{label}</span>
                      <span className={`mt-1 block text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{description}</span>
                    </span>
                    <ChevronRight className={`ml-auto h-4 w-4 shrink-0 ${isLight ? 'text-gray-400' : 'text-[#777777]'}`} />
                  </button>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'addresses' && (
            <div className="grid gap-2 md:gap-3 md:grid-cols-2">
              {addresses.length === 0 ? (
                <div className={`rounded-2xl border p-8 md:p-10 text-center md:col-span-2 transition-colors ${isLight ? 'bg-white border-gray-200' : 'bg-[#0A0A0A] border-white/5'}`}>
                  <MapPin className="mx-auto mb-2 md:mb-3 h-8 w-8 md:h-10 md:w-10 text-[#888888]" />
                  <p className={`text-sm md:text-base ${isLight ? 'text-gray-500' : 'text-[#DDDDDD]'}`}>No addresses added</p>
                </div>
              ) : (
                addresses.map((addr) => (
                  <div key={addr.id} className={`rounded-2xl border p-4 md:p-5 transition-colors ${isLight ? 'bg-white border-gray-200' : 'bg-[#0A0A0A] border-white/5'}`}>
                    <div className="flex items-start justify-between gap-2 md:gap-3">
                      <div>
                        <p className={`font-semibold text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-white'}`}>{addr.label}</p>
                        <p className={`mt-0.5 md:mt-1 text-xs md:text-sm ${isLight ? 'text-gray-600' : 'text-[#DDDDDD]'}`}>{addr.street}, {addr.area}</p>
                        {addr.landmark && <p className={`text-[9px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{addr.landmark}</p>}
                      </div>
                      <button onClick={() => handleDeleteAddress(addr.id)} className="text-[9px] md:text-xs font-semibold text-red-400 hover:text-red-500">
                        Delete
                      </button>
                    </div>
                    <div className={`mt-3 md:mt-4 flex items-center justify-between text-[9px] md:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>
                      <span>Delivery Fee: NPR {addr.deliveryFee}</span>
                      {addr.isDefault && <span className="rounded-full bg-[#C9A84C]/10 px-1.5 md:px-2 py-0.5 md:py-1 text-[#C9A84C]">Default</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
          </main>
        </div>
      </div>
    </div>
  );
}
