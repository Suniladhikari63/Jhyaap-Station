import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Search, Clock, Truck, Phone, Navigation, XCircle, User } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { notificationService } from '@/lib/notifications';
import DeliveryMap from '@/components/DeliveryMap';
import { getAdminRiderTrackingLocation, getBackendOrders, getBackendRiders, assignRiderToOrder } from '@/lib/backendAPI';
import { adminPath } from '@/lib/adminRoutes';
const ACTIVE_ORDER_STATUSES = ['accepted', 'preparing', 'out_for_delivery', 'picked_up'];


export default function AdminDeliveryPageFixed() {
  const [orders, setOrders] = useState([]);
  const [riders, setRiders] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [trackingError, setTrackingError] = useState('');
  const [assigningOrderId, setAssigningOrderId] = useState('');
  const refreshingLocationsRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getBackendOrders(),
      getBackendRiders(),
    ]).then(([remoteOrders, remoteRiders]) => {
      if (!active) return;
      if (!Array.isArray(remoteOrders) || !Array.isArray(remoteRiders)) {
        throw new Error('The backend returned invalid delivery data.');
      }
      const deliveryOrders = remoteOrders.map((order) => ({
        id: order.id,
        orderId: order.order_number || order.id,
        customer: order.customer_name || order.customer_id || 'Customer',
        address: order.delivery_address || '',
        phone: order.customer_phone || '',
        riderId: order.rider_id,
        status: order.status,
        total: Number(order.total || 0),
        createdAt: order.created_at,
        currentLocation: null,
        coordinates: null,
        customerNotified: false,
        items: order.items || [],
      }));
      setOrders(deliveryOrders);
      setRiders(remoteRiders.map((rider) => {
        const activeOrders = deliveryOrders.filter((order) => order.riderId === rider.id && !['delivered', 'cancelled'].includes(order.status)).length;
        return {
          id: rider.id,
          name: rider.name && rider.name !== 'undefined' && rider.name.trim() ? rider.name : 'Rider',
          phone: rider.phone_number || '',
          status: activeOrders ? 'busy' : rider.status === 'active' && rider.is_available ? 'available' : 'offline',
          currentLocation: '',
          coordinates: null,
          activeOrders,
          completedToday: null,
          rating: null,
          lastUpdate: null,
        };
      }));
    }).catch((error) => {
      if (active) setLoadError(error.message || 'Could not load delivery operations.');
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const refreshRiderLocations = async () => {
      if (refreshingLocationsRef.current || document.visibilityState !== 'visible') return;
      const activeOrders = orders.filter((order) => order.riderId && ACTIVE_ORDER_STATUSES.includes(order.status));
      refreshingLocationsRef.current = true;
      try {
        const locations = await Promise.allSettled(activeOrders.map(async (order) => {
          try {
            const result = await getAdminRiderTrackingLocation(order.id);
            return result.status === 'success' && result.data ? { riderId: order.riderId, data: result.data } : null;
          } catch (error) {
            throw new Error(`Could not read live location for ${order.orderId}: ${error.message}`);
          }
        }));
        const latestByRider = new Map();
        locations.forEach((result) => {
          if (result.status !== 'fulfilled' || !result.value) return;
          const { riderId, data } = result.value;
          const previous = latestByRider.get(riderId);
          if (!previous || new Date(data.updated_at || 0) > new Date(previous.updated_at || 0)) {
            latestByRider.set(riderId, data);
          }
        });
        const locationFailure = locations.find((result) => result.status === 'rejected');
        setTrackingError(locationFailure?.reason?.message || '');
        setRiders((current) => current.map((rider) => {
          const update = latestByRider.get(rider.id);
          const activeOrderCount = orders.filter((order) => order.riderId === rider.id && !['delivered', 'cancelled'].includes(order.status)).length;
          const locationAge = update?.updated_at ? Date.now() - new Date(update.updated_at).getTime() : Infinity;
          if (update && locationAge <= 60000 && Number.isFinite(Number(update.lat)) && Number.isFinite(Number(update.lng))) {
            return {
              ...rider,
              status: 'busy',
              coordinates: { lat: Number(update.lat), lng: Number(update.lng) },
              heading: Number(update.heading ?? rider.heading ?? 0),
              currentLocation: `${Number(update.lat).toFixed(5)}, ${Number(update.lng).toFixed(5)}`,
              lastUpdate: update.updated_at,
              activeOrders: activeOrderCount,
            };
          }
          return {
            ...rider,
            status: activeOrderCount ? 'busy' : rider.status === 'offline' ? 'offline' : 'available',
            coordinates: null,
            currentLocation: '',
            lastUpdate: update?.updated_at || null,
            activeOrders: activeOrderCount,
          };
        }));
      } finally {
        refreshingLocationsRef.current = false;
      }
    };
    refreshRiderLocations();
    const interval = setInterval(refreshRiderLocations, 5000);
    return () => clearInterval(interval);
  }, [orders]);
  const { theme } = useThemeStore();
  const isLight = theme === 'light';

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('orders');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [selectedRider, setSelectedRider] = useState(null);
  const [showRiderMap, setShowRiderMap] = useState(false);

  useEffect(() => {
    if (!selectedRider) return;
    const updatedRider = riders.find((rider) => rider.id === selectedRider.id);
    if (updatedRider && updatedRider !== selectedRider) setSelectedRider(updatedRider);
  }, [riders, selectedRider]);

  const filteredOrders = orders.filter((o) => {
    if (query && query.trim()) {
      const q = query.toLowerCase();
      const customer = o.customer || '';
      const orderId = o.orderId || '';
      const address = o.address || '';
      return customer.toLowerCase().includes(q) || orderId.toLowerCase().includes(q) || address.toLowerCase().includes(q);
    }
    return true;
  }).filter((o) => statusFilter === 'all' || o.status === statusFilter);

  const filteredRiders = riders.filter((r) => {
    if (query && query.trim()) {
      const q = query.toLowerCase();
      const name = r.name || '';
      const phone = r.phone || '';
      const location = r.currentLocation || '';
      return name.toLowerCase().includes(q) || phone.includes(q) || location.toLowerCase().includes(q);
    }
    return true;
  });

  const pendingOrders = orders.filter((o) => !o.riderId && !['delivered', 'cancelled'].includes(o.status)).length;
  const activeDeliveries = orders.filter((o) => o.riderId && !['delivered', 'cancelled'].includes(o.status)).length;
  const availableRiders = riders.filter((r) => r.status === 'available').length;

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'out_for_delivery':
        return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
      case 'assigned':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'accepted':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'delivered':
        return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'cancelled':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      default:
        return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  const getRiderStatusColor = (status) => {
    switch (status) {
      case 'available':
        return 'bg-green-500/20 text-green-400';
      case 'busy':
        return 'bg-blue-500/20 text-blue-400';
      case 'offline':
        return 'bg-gray-500/20 text-gray-400';
      default:
        return 'bg-gray-500/20 text-gray-400';
    }
  };

  const assignRider = async (orderId, riderId) => {
    const order = orders.find(o => o.id === orderId);
    const rider = riders.find(r => r.id === riderId);
    if (!order || !rider || assigningOrderId) return;
    setAssigningOrderId(orderId);
    setLoadError('');
    try {
      await assignRiderToOrder(orderId, riderId);
      const nextOrders = orders.map((item) => item.id === orderId
        ? { ...item, riderId, status: 'assigned' }
        : item);
      setOrders(nextOrders);
      setRiders((current) => current.map((item) => {
        const activeOrders = nextOrders.filter((nextOrder) => nextOrder.riderId === item.id && !['delivered', 'cancelled'].includes(nextOrder.status)).length;
        return {
          ...item,
          activeOrders,
          status: activeOrders ? 'busy' : item.status === 'offline' ? 'offline' : 'available',
        };
      }));
      notificationService.showOrderNotification({ ...order, riderId, status: 'assigned' }, 'assigned');
    } catch (error) {
      console.error('Failed to assign rider:', error);
      setLoadError(error.message || 'Failed to assign rider. Please try again.');
    } finally {
      setAssigningOrderId('');
    }
  };

  const selectRiderForTracking = (rider) => {
    setSelectedRider(rider);
    setShowRiderMap(true);
  };

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 animate-fade-in">
      <AdminBackButton />
      
      <div className={`panel grid gap-6 border-[#C9A84C]/30 bg-gradient-to-r from-[#C9A84C]/15 via-[#C9A84C]/5 to-transparent p-5 shadow-xl shadow-[#C9A84C]/10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:p-7 ${
        isLight ? 'border-gray-200' : ''
      }`}>
        <div>
          <h1 className={`font-display text-3xl font-bold tracking-tight ${isLight ? 'text-gray-900' : 'text-white'}`}>Delivery Management</h1>
          <p className={`mt-2 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Dispatch orders and monitor rider GPS when an assigned rider accepts and starts a delivery. Update order status and payment details in Orders.</p>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center lg:justify-end">
          <Link to={adminPath('orders')} className={`inline-flex items-center justify-center rounded-xl border px-4 py-2.5 text-sm font-bold ${isLight ? 'border-gray-300 text-gray-800' : 'border-white/10 text-white'}`}>
            Manage orders
          </Link>
          <Link to={adminPath('riders')} className="inline-flex items-center justify-center rounded-xl bg-[#C9A84C] px-4 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#D9B85C]">
            Register Rider
          </Link>
        </div>
      </div>

      {(loadError || trackingError) && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{loadError || trackingError}</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ['Pending Orders', pendingOrders],
          ['Active Deliveries', activeDeliveries],
          ['Available Riders', availableRiders],
        ].map(([label, value]) => (
          <div key={label} className={`panel rounded-2xl border px-5 py-4 ${
            isLight ? 'bg-white border-gray-200' : 'bg-[#0D0D0D]/50 border-white/10'
          }`}>
            <p className={`text-xs font-medium uppercase tracking-wide ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{label}</p>
            <p className={`mt-1 text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className={`panel rounded-2xl border p-2 ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#0D0D0D]/50 border-white/10'
      }`}>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setActiveTab('orders')}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === 'orders'
                ? 'bg-[#C9A84C] text-[#0D0D0D]'
                : isLight 
                  ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  : 'text-gray-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            Orders ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab('riders')}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === 'riders'
                ? 'bg-[#C9A84C] text-[#0D0D0D]'
                : isLight 
                  ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  : 'text-gray-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            Riders ({riders.length})
          </button>
        </div>
      </div>

      {/* Orders Tab */}
      {activeTab === 'orders' && (
        <>
          <div className={`panel rounded-2xl border p-4 sm:p-6 ${
            isLight 
              ? 'bg-white border-gray-200' 
              : 'bg-[#0D0D0D]/50 border-white/10'
          }`}>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
              <div className="relative min-w-0">
                <Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-gray-400'}`} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search orders..."
                  className={`w-full rounded-lg border pl-10 pr-4 py-2.5 text-sm outline-none focus:border-[#C9A84C]/50 ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={`w-full rounded-lg border px-4 py-2.5 text-sm outline-none focus:border-[#C9A84C]/50 ${
                  isLight
                    ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white'
                    : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                }`}
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="out_for_delivery">Out for Delivery</option>
                <option value="accepted">Accepted</option>
                <option value="delivered">Delivered</option>
              </select>
            </div>
          </div>

          <div className={`panel rounded-2xl border overflow-hidden ${
            isLight 
              ? 'bg-white border-gray-200' 
              : 'bg-[#0D0D0D]/50 border-white/10'
          }`}>
            <div className="grid gap-3 p-3 lg:hidden">
              {filteredOrders.map((order) => {
                const rider = riders.find((r) => r.id === order.riderId);
                return (
                  <article key={order.id} className={`rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{order.orderId}</p>
                        <p className={`mt-1 text-sm ${isLight ? 'text-gray-700' : 'text-gray-200'}`}>{order.customer}</p>
                        <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{order.phone}</p>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusColor(order.status)}`}>
                        {order.status.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <div className={`mt-3 space-y-2 border-t pt-3 text-sm ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                      <p className={`${isLight ? 'text-gray-600' : 'text-gray-300'}`}>{order.address}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs. {order.total?.toFixed(2) || '0.00'}</span>
                        <span className={`inline-flex items-center gap-1 text-xs ${isLight ? 'text-gray-600' : 'text-gray-300'}`}><Clock className="h-3 w-3" />{rider?.lastUpdate ? `GPS ${new Date(rider.lastUpdate).toLocaleTimeString()}` : 'GPS waiting'}</span>
                      </div>
                      {rider && (
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-[#C9A84C]" />
                          <span className={`text-sm ${isLight ? 'text-gray-800' : 'text-gray-200'}`}>{rider.name} · {rider.phone}</span>
                        </div>
                      )}
                      <select
                        aria-label={`Assign rider for ${order.orderId}`}
                        value={order.riderId || ''}
                        disabled={assigningOrderId === order.id}
                        onChange={(e) => assignRider(order.id, e.target.value)}
                        className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#C9A84C]/50 ${
                          isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                        }`}
                      >
                        <option value="">Assign Rider</option>
                        {riders.filter(r => r.status === 'available' || r.id === order.riderId).map(r => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                    {order.riderId && !rider?.coordinates && <p className={`mt-3 text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Waiting for the rider to accept and send a GPS update.</p>}
                  </article>
                );
              })}
              {filteredOrders.length === 0 && (
                <div className="p-8 text-center">
                  <Truck className={`mx-auto mb-3 h-10 w-10 ${isLight ? 'text-gray-400' : 'text-gray-600'}`} />
                  <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>No orders found</p>
                </div>
              )}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1050px]">
                <thead className={`border-b ${
                  isLight 
                    ? 'border-gray-200 bg-gray-50' 
                    : 'border-white/10 bg-[#0A0A0A]/50'
                }`}>
                  <tr>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Order ID</th>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Customer</th>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Address</th>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Amount</th>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Rider</th>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Status</th>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>ETA</th>
                    <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${
                  isLight ? 'divide-gray-200' : 'divide-white/5'
                }`}>
                  {filteredOrders.map((order) => {
                    const rider = riders.find((r) => r.id === order.riderId);
                    return (
                      <tr key={order.id} className={`transition-colors ${
                        isLight ? 'hover:bg-gray-50' : 'hover:bg-white/5'
                      }`}>
                        <td className={`px-6 py-4 font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{order.orderId}</td>
                        <td className="px-6 py-4">
                          <div>
                            <p className={`text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{order.customer}</p>
                            <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{order.phone}</p>
                          </div>
                        </td>
                        <td className={`px-6 py-4 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>{order.address}</td>
                        <td className={`px-6 py-4 text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs. {order.total?.toFixed(2) || '0.00'}</td>
                        <td className="px-6 py-4">
                          {rider && (
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-[#C9A84C]" />
                              <div>
                                <p className={`text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{rider.name}</p>
                                <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{rider.phone}</p>
                              </div>
                            </div>
                          )}
                          <select
                            aria-label={`Assign rider for ${order.orderId}`}
                            value={order.riderId || ''}
                            disabled={assigningOrderId === order.id}
                            onChange={(e) => assignRider(order.id, e.target.value)}
                            className={`rounded-lg border px-3 py-1.5 text-sm outline-none focus:border-[#C9A84C]/50 ${
                              isLight
                                ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white'
                                : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                            }`}
                          >
                            <option value="">Assign Rider</option>
                            {riders.filter(r => r.status === 'available' || r.id === order.riderId).map(r => (
                              <option key={r.id} value={r.id}>{r.name}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusColor(order.status)}`}>
                            {order.status.replace('_', ' ').toUpperCase()}
                          </span>
                        </td>
                        <td className={`px-6 py-4 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>
                          <Clock className="h-3 w-3" />
                          {rider?.lastUpdate ? new Date(rider.lastUpdate).toLocaleTimeString() : 'Waiting for GPS'}
                        </td>
                        <td className="px-6 py-4">
                          <Link to={adminPath('orders')} className="text-xs font-semibold text-[#C9A84C] hover:underline">Manage order</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredOrders.length === 0 && (
              <div className="p-12 text-center">
                <Truck className={`mx-auto h-12 w-12 mb-4 ${isLight ? 'text-gray-400' : 'text-gray-600'}`} />
                <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>No orders found</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Riders Tab */}
      {activeTab === 'riders' && (
        <>
          <div className={`panel rounded-2xl border p-4 sm:p-6 ${
            isLight 
              ? 'bg-white border-gray-200' 
              : 'bg-[#0D0D0D]/50 border-white/10'
          }`}>
            <div className="relative min-w-0">
              <Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-gray-400'}`} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search riders..."
                className={`w-full rounded-lg border pl-10 pr-4 py-2.5 text-sm outline-none focus:border-[#C9A84C]/50 ${
                  isLight 
                    ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                    : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {filteredRiders.map((rider) => (
              <div key={rider.id} className={`panel rounded-2xl border p-6 ${
                isLight 
                  ? 'bg-white border-gray-200' 
                  : 'bg-[#0D0D0D]/50 border-white/10'
              }`}>
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#C9A84C] to-[#A68B3D] text-lg font-bold text-white">
                      {rider.name.charAt(0)}
                    </div>
                    <div>
                      <p className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{rider.name}</p>
                      <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{rider.phone}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${getRiderStatusColor(rider.status)}`}>
                    {rider.status.toUpperCase()}
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Location</span>
                    <span className={isLight ? 'text-gray-900' : 'text-white'}>{rider.currentLocation || 'No live GPS'}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Active Orders</span>
                    <span className={isLight ? 'text-gray-900' : 'text-white'}>{rider.activeOrders}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Completed Today</span>
                    <span className={isLight ? 'text-gray-900' : 'text-white'}>{rider.completedToday ?? '—'}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Rating</span>
                    <span className={isLight ? 'text-gray-900' : 'text-white'}>{rider.rating ?? '—'}</span>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <button className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors border-none cursor-pointer ${
                    isLight 
                      ? 'border-gray-200 bg-gray-50 text-gray-900 hover:bg-gray-100' 
                      : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                  }`}>
                    <Phone className="h-4 w-4 inline mr-1" />
                    Call
                  </button>
                  <button 
                    onClick={() => selectRiderForTracking(rider)}
                    disabled={rider.status === 'offline'}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold transition-colors border-none cursor-pointer ${
                      rider.status === 'offline'
                        ? 'bg-gray-500/20 text-gray-400 cursor-not-allowed'
                        : 'bg-[#C9A84C] text-[#0D0D0D] hover:bg-[#D9B85C]'
                    }`}
                  >
                    <Navigation className="h-4 w-4 inline mr-1" />
                    Track
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Rider Tracking Map Modal */}
      {showRiderMap && selectedRider && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className={`panel rounded-2xl border max-w-5xl w-full max-h-[90vh] overflow-hidden ${
            isLight 
              ? 'bg-white border-gray-200' 
              : 'bg-[#0D0D0D]/50 border-white/10'
          }`}>
            <div className="p-6 border-b border-white/10 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <User className="h-5 w-5 text-[#C9A84C]" />
                <div>
                  <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Tracking {selectedRider.name}</h2>
                  <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{selectedRider.phone}</p>
                </div>
              </div>
              <button 
                onClick={() => setShowRiderMap(false)}
                className={`rounded-lg p-2 transition-colors border-none bg-transparent cursor-pointer ${
                  isLight 
                    ? 'text-gray-400 hover:bg-gray-100 hover:text-gray-900' 
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Map Area */}
                <div className="aspect-video rounded-lg overflow-hidden relative">
                  <DeliveryMap 
                    riders={riders.filter(r => r.status !== 'offline')}
                    selectedRider={selectedRider}
                    onRiderSelect={setSelectedRider}
                    height="100%"
                  />
                </div>

                {/* Rider Details & Active Orders */}
                <div className="space-y-4">
                  <div className={`p-4 rounded-lg border ${
                    isLight 
                      ? 'bg-gray-50 border-gray-200' 
                      : 'bg-[#0A0A0A]/50 border-white/10'
                  }`}>
                    <h3 className={`text-sm font-semibold mb-3 ${isLight ? 'text-gray-900' : 'text-white'}`}>Rider Status</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Status</span>
                        <span className={`font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{selectedRider.status.toUpperCase()}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Active Orders</span>
                        <span className={`font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{selectedRider.activeOrders}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Completed Today</span>
                        <span className={`font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{selectedRider.completedToday}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Rating</span>
                        <span className={`font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{selectedRider.rating}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>Last Update</span>
                        <span className={`font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>
                          {selectedRider.lastUpdate ? new Date(selectedRider.lastUpdate).toLocaleTimeString() : 'N/A'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className={`p-4 rounded-lg border ${
                    isLight 
                      ? 'bg-gray-50 border-gray-200' 
                      : 'bg-[#0A0A0A]/50 border-white/10'
                  }`}>
                    <h3 className={`text-sm font-semibold mb-3 ${isLight ? 'text-gray-900' : 'text-white'}`}>Active Orders</h3>
                    {orders.filter(o => o.riderId === selectedRider.id && !['delivered', 'cancelled'].includes(o.status)).length > 0 ? (
                      <div className="space-y-2">
                        {orders.filter(o => o.riderId === selectedRider.id && !['delivered', 'cancelled'].includes(o.status)).map(order => (
                          <div key={order.id} className={`p-3 rounded border ${
                            isLight 
                              ? 'bg-white border-gray-200' 
                              : 'bg-[#0A0A0A]/50 border-white/10'
                          }`}>
                            <div className="flex justify-between items-center mb-1">
                              <span className={`text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{order.orderId}</span>
                              <span className={`text-xs px-2 py-1 rounded ${getStatusColor(order.status)}`}>
                                {order.status.replace('_', ' ').toUpperCase()}
                              </span>
                            </div>
                            <div className={`text-xs ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
                              {order.customer} - {order.address}
                            </div>
                            <div className="flex items-center gap-1 mt-1">
                              <Clock className="h-3 w-3 text-[#C9A84C]" />
                              <span className={`text-xs ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>{selectedRider.lastUpdate ? `GPS updated ${new Date(selectedRider.lastUpdate).toLocaleTimeString()}` : 'Waiting for rider GPS'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>No active orders</p>
                    )}
                  </div>

                  <button 
                    onClick={() => {
                      if (selectedRider.status === 'available') {
                        notificationService.show(`Calling ${selectedRider.name}`, {
                          body: selectedRider.phone,
                          tag: `call-${selectedRider.id}`
                        });
                      }
                    }}
                    disabled={selectedRider.status === 'offline'}
                    className={`w-full rounded-lg px-4 py-3 text-sm font-medium transition-colors border-none cursor-pointer flex items-center justify-center gap-2 ${
                      selectedRider.status === 'offline'
                        ? 'bg-gray-500/20 text-gray-400 cursor-not-allowed'
                        : 'bg-[#C9A84C] text-[#0D0D0D] hover:bg-[#D9B85C]'
                    }`}
                  >
                    <Phone className="h-4 w-4" />
                    Call Rider
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
