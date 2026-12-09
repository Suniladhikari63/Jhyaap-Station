import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useOrdersStore } from '@/store/ordersStore';
import LiveOrderTrackingPanel from '@/components/tracking/LiveOrderTrackingPanel';
import {
  ArrowUpRight,
  ChevronDown,
  CircleUserRound,
  Clock3,
  Download,
  Eye,
  ExternalLink,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';
import {
  assignRiderToOrder,
  declineBackendOrderAssignment,
  getPaymentScreenshot,
  getBackendOrders,
  getBackendRiders,
  updateBackendOrderPayment,
  updateBackendOrderStatus,
  deleteBackendOrder,
} from '@/lib/backendAPI';
import { useAuth } from '@/contexts/AuthContext';
import { hasAdminPermission } from '@/lib/adminPermissions';
import AdminWorkflowLinks from '@/components/admin/AdminWorkflowLinks';
import { adminPath } from '@/lib/adminRoutes';

const STATUS_OPTIONS = [
  'placed',
  'confirmed',
  'accepted',
  'preparing',
  'out_for_delivery',
  'picked_up',
  'delivered',
  'cancelled',
];
const ORDER_TRACKING_STEPS = ['placed', 'confirmed', 'preparing', 'out_for_delivery', 'delivered'];
const ORDER_FILTERS = [
  { id: 'all', label: 'All orders' },
  { id: 'new', label: 'New' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready_for_pickup', label: 'Ready for pickup' },
  { id: 'out_for_delivery', label: 'Out for delivery' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];
const PAID_PAYMENT_STATUSES = ['paid', 'completed', 'succeeded'];

function getPaymentStatusLabel(status) {
  const normalized = String(status || 'pending').toLowerCase();
  if (normalized === 'delivery_fee_verification_pending') return 'Fee verification pending';
  return normalized.replace(/_/g, ' ');
}

function getPaymentStatusClass(status) {
  const normalized = String(status || 'pending').toLowerCase();
  if (PAID_PAYMENT_STATUSES.includes(normalized)) return 'bg-emerald-500/10 text-emerald-600';
  if (normalized === 'under_review' || normalized === 'delivery_fee_verification_pending') {
    return 'bg-amber-500/10 text-amber-600';
  }
  return 'bg-orange-500/10 text-orange-600';
}

function getOrderStage(status) {
  if (status === 'pending' || status === 'placed') return 'new';
  if (status === 'confirmed') return 'confirmed';
  if (status === 'accepted') return 'ready_for_pickup';
  if (status === 'preparing') return 'preparing';
  if (['out_for_delivery', 'picked_up'].includes(status)) return 'out_for_delivery';
  if (status === 'delivered') return 'delivered';
  if (status === 'cancelled') return 'cancelled';
  return 'new';
}

export default function AdminOrdersPage() {
  const { user } = useAuth();
  const canUpdateOrders = hasAdminPermission(user?.role, 'orders:write');
  const canWritePayments = hasAdminPermission(user?.role, 'payments:write');
  const orders = useOrdersStore((s) => s.orders);
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const hydrateOrders = useOrdersStore((s) => s.hydrateOrders);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [deletingOrderIds, setDeletingOrderIds] = useState([]);
  const [trackingOrderId, setTrackingOrderId] = useState(null);
  const [pageError, setPageError] = useState('');
  const [orderFilter, setOrderFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [riderFilter, setRiderFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [riders, setRiders] = useState([]);
  const [statusDraft, setStatusDraft] = useState('');
  const [riderDraft, setRiderDraft] = useState('');
  const [paymentStatusDraft, setPaymentStatusDraft] = useState('');
  const [remainingDueDraft, setRemainingDueDraft] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [assigningRider, setAssigningRider] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const ordersRefreshRef = useRef(null);

  const fetchOrders = async () => {
    if (ordersRefreshRef.current) return ordersRefreshRef.current;

    const refresh = (async () => {
    setRefreshing(true);
    try {
      const remoteOrders = await getBackendOrders();
      if (!Array.isArray(remoteOrders)) throw new Error('The backend returned an invalid order list.');
      const normalized = remoteOrders.map((order) => ({
        ...order,
        status: order.status === 'pending' ? 'placed' : order.status,
        createdAt: order.created_at,
        updatedAt: order.updated_at,
        userId: order.customer_id,
        deliveryRider: order.delivery_rider ? {
          ...order.delivery_rider,
          phone: order.delivery_rider.phone_number,
          vehicle: order.delivery_rider.vehicle_type,
          lat: null,
          lng: null,
        } : order.deliveryRider || null,
        customer_name: order.customer_name || 'Unknown',
        customer_phone: order.customer_phone || null,
        alternative_phone: order.alternative_phone || null,
        paymentMethod: order.payment_method || 'cod',
        paymentStatus: order.payment_status || 'pending',
        source: order.source || 'Website',
        remainingDue: Number(order.remaining_due ?? order.total ?? 0),
        paymentScreenshot: order.payment_screenshot || null,
        deliveryFeePaymentMethod: order.delivery_fee_payment_method || null,
        deliveryFee: Number(order.delivery_fee || 0),
        discount: Number(order.discount_amount || 0),
        address: {
          label: 'Delivery address',
          area: order.delivery_address || 'Kathmandu',
          street: order.delivery_address || '',
        },
        notes: order.delivery_notes || '',
        items: order.items || [],
        destinationCoords: null,
        order_number: order.order_number || null,
      }));
      hydrateOrders(normalized);
      setPageError('');
    } catch (error) {
      console.error('Admin orders could not be loaded:', error);
      setPageError(error.message || 'Unable to load orders from the backend.');
    } finally {
      setRefreshing(false);
    }
    })();

    ordersRefreshRef.current = refresh;
    try {
      return await refresh;
    } finally {
      if (ordersRefreshRef.current === refresh) ordersRefreshRef.current = null;
    }
  };

  const patchOrder = (orderId, changes) => {
    const currentOrders = useOrdersStore.getState().orders;
    hydrateOrders(currentOrders.map((order) => (
      order.id === orderId ? { ...order, ...changes } : order
    )));
  };

  const handlePaymentSave = async (order) => {
    if (savingPayment || !canWritePayments) return;
    if (paymentStatusDraft === 'paid') {
      setPageError('Use Payments & COD to verify a payment. Order details cannot mark payments paid.');
      return;
    }
    const remainingDue = Number(remainingDueDraft);
    if (!Number.isFinite(remainingDue) || remainingDue < 0 || remainingDue > Number(order.total || 0)) {
      setPageError('Remaining due must be between Rs 0 and the order total.');
      return;
    }

    setSavingPayment(true);
    setPageError('');
    setSaveMessage('');
    try {
      const saved = await updateBackendOrderPayment(order.id, paymentStatusDraft, remainingDue);
      const savedDue = Number(saved.remaining_due ?? remainingDue);
      const savedStatus = saved.payment_status || paymentStatusDraft;
      patchOrder(order.id, {
        paymentStatus: savedStatus,
        payment_status: savedStatus,
        remainingDue: savedDue,
        remaining_due: savedDue,
      });
      setSaveMessage('Payment status and remaining due saved. The rider will see the updated amount.');
    } catch (error) {
      console.error(`Payment details for order ${order.id} could not be saved:`, error);
      setPageError(error.message || 'Unable to save payment details.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleVerifyPayment = async (order) => {
    if (!canWritePayments || !order.paymentScreenshot || savingPayment) return;
    const total = Number(order.total || 0);
    const claimedAmount = order.paymentMethod === 'cod'
      ? Number(order.deliveryFee || 0)
      : total;
    if (claimedAmount <= 0 || claimedAmount > total) {
      setPageError('The claimed payment amount is invalid. Update the payment details manually.');
      return;
    }

    setSavingPayment(true);
    setPageError('');
    setSaveMessage('');
    try {
      const remainingDue = Math.max(0, total - claimedAmount);
      const paymentStatus = 'under_review';
      const saved = await updateBackendOrderPayment(order.id, paymentStatus, remainingDue);
      const savedDue = Number(saved.remaining_due ?? remainingDue);
      const savedStatus = saved.payment_status || paymentStatus;
      patchOrder(order.id, {
        paymentStatus: savedStatus,
        payment_status: savedStatus,
        remainingDue: savedDue,
        remaining_due: savedDue,
      });
      setSaveMessage(`Payment proof sent for staff review. Claimed remaining balance is Rs ${remainingDue.toLocaleString()}.`);
    } catch (error) {
      console.error(`Payment proof for order ${order.id} could not be verified:`, error);
      setPageError(error.message || 'Unable to verify this payment proof.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleViewPaymentScreenshot = async (screenshotPath) => {
    const previewWindow = window.open('about:blank', '_blank');
    if (!previewWindow) {
      setPageError('Allow pop-ups to view the payment screenshot.');
      return;
    }
    previewWindow.opener = null;
    try {
      const image = await getPaymentScreenshot(screenshotPath);
      const imageUrl = URL.createObjectURL(image);
      previewWindow.location.href = imageUrl;
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 60_000);
    } catch (error) {
      previewWindow.close();
      setPageError(error.message || 'Unable to open the payment screenshot.');
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    if (!canUpdateOrders) return;
    let active = true;
    getBackendRiders()
      .then((riderList) => {
        if (active && Array.isArray(riderList)) setRiders(riderList);
      })
      .catch((error) => {
        console.error('Admin riders could not be loaded for order assignment:', error);
      });
    return () => { active = false; };
  }, [canUpdateOrders]);

  const handleStatusChange = async (order, status) => {
    if (updatingOrderId || !canUpdateOrders || !status || status === order.status) return;
    setUpdatingOrderId(order.id);
    setPageError('');
    setSaveMessage('');
    try {
      const saved = await updateBackendOrderStatus(order.id, status === 'placed' ? 'pending' : status);
      const savedStatus = saved.status || (status === 'placed' ? 'pending' : status);
      const assignedRiderId = saved.rider_id || order.rider_id;
      const assignedRider = assignedRiderId
        ? riders.find((rider) => rider.id === assignedRiderId)
        : null;
      patchOrder(order.id, {
        status: savedStatus === 'pending' ? 'placed' : savedStatus,
        ...(assignedRiderId ? {
          rider_id: assignedRiderId,
          ...(assignedRider ? {
            deliveryRider: {
              ...assignedRider,
              phone: assignedRider.phone_number,
              vehicle: assignedRider.vehicle_type,
            },
          } : {}),
        } : {}),
      });
      setSaveMessage('Order status saved and updated for the customer.');
    } catch (error) {
      console.error(`Order ${order.id} status update failed:`, error);
      setPageError(error.message || 'Unable to update the order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleAssignRider = async (order, riderId) => {
    if (!riderId || riderId === (order.deliveryRider?.id || order.rider_id) || assigningRider || !canUpdateOrders) return;
    setAssigningRider(true);
    setPageError('');
    setSaveMessage('');
    try {
      const saved = await assignRiderToOrder(order.id, riderId);
      const assignedRiderId = saved.rider_id || riderId;
      const assignedRider = riders.find((rider) => rider.id === assignedRiderId);
      patchOrder(order.id, {
        rider_id: assignedRiderId,
        ...(assignedRider ? {
          deliveryRider: {
            ...assignedRider,
            phone: assignedRider.phone_number,
            vehicle: assignedRider.vehicle_type,
          },
        } : {}),
      });
      setSaveMessage('Order assigned. The rider can now view its details and delivery location.');
    } catch (error) {
      console.error(`Rider assignment for order ${order.id} failed:`, error);
      setPageError(error.message || 'Unable to assign this rider.');
    } finally {
      setAssigningRider(false);
    }
  };

  const handleDeclineAssignment = async (order) => {
    if (updatingOrderId || !canUpdateOrders || !order.rider_id) return;
    setUpdatingOrderId(order.id);
    setPageError('');
    setSaveMessage('');
    try {
      const saved = await declineBackendOrderAssignment(order.id);
      patchOrder(order.id, {
        status: saved.status === 'pending' ? 'placed' : saved.status,
        rider_id: null,
        deliveryRider: null,
      });
      setStatusDraft('pending');
      setRiderDraft('');
      setSaveMessage('Assignment declined and returned to the dispatch queue.');
    } catch (error) {
      console.error(`Assignment decline for order ${order.id} failed:`, error);
      setPageError(error.message || 'Unable to decline this assignment.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleDeleteOrders = async (ordersToDelete) => {
    if (!canUpdateOrders || deletingOrderIds.length || !ordersToDelete.length) return;
    const orderIds = [...new Set(ordersToDelete.map((order) => order.id))];
    const label = orderIds.length === 1
      ? `order ${orderLabel(ordersToDelete[0])}`
      : `${orderIds.length} selected orders`;
    if (!window.confirm(`Permanently delete ${label}? This cannot be undone.`)) return;

    setDeletingOrderIds(orderIds);
    setPageError('');
    setSaveMessage('');
    const deletedIds = [];
    const failedLabels = [];
    for (const order of ordersToDelete) {
      try {
        await deleteBackendOrder(order.id);
        deletedIds.push(order.id);
      } catch (error) {
        failedLabels.push(orderLabel(order));
        console.error(`Order ${order.id} could not be deleted:`, error);
      }
    }

    if (deletedIds.length) {
      const remainingOrders = useOrdersStore.getState().orders.filter((order) => !deletedIds.includes(order.id));
      hydrateOrders(remainingOrders);
      setSelectedOrderIds((current) => current.filter((id) => !deletedIds.includes(id)));
      if (deletedIds.includes(selectedOrderId)) setSelectedOrderId(null);
    }
    if (failedLabels.length) {
      setPageError(`Could not delete: ${failedLabels.join(', ')}.`);
    } else {
      setSaveMessage(orderIds.length === 1
        ? 'Order deleted permanently.'
        : `${orderIds.length} orders deleted permanently.`);
    }
    setDeletingOrderIds([]);
  };

  // Auto-refresh when page becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !ordersRefreshRef.current) {
        fetchOrders();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && !ordersRefreshRef.current) fetchOrders();
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const sorted = useMemo(() => [...orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  ), [orders]);

  const liveOrders = useMemo(
    () => sorted.filter((order) => ['out_for_delivery', 'picked_up'].includes(order.status)),
    [sorted],
  );
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const normalizedSearch = deferredSearchQuery.trim().toLowerCase();
  const orderSearchIndex = useMemo(() => new Map(sorted.map((order) => [
    order.id,
    [
      order.order_number,
      order.id,
      order.customer_name,
      order.customer_phone,
      order.alternative_phone,
      order.delivery_address,
    ].filter(Boolean).join(' ').toLowerCase(),
  ])), [sorted]);
  const visibleOrders = useMemo(() => sorted.filter((order) => {
    const matchesFilter = orderFilter === 'all' || getOrderStage(order.status) === orderFilter;
    const paymentStatus = String(order.paymentStatus || 'pending').toLowerCase();
    const matchesPayment = paymentFilter === 'all'
      || (paymentFilter === 'paid' && PAID_PAYMENT_STATUSES.includes(paymentStatus))
      || (paymentFilter === 'pending' && !PAID_PAYMENT_STATUSES.includes(paymentStatus));
    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
    const matchesRider = riderFilter === 'all'
      || (riderFilter === 'unassigned' && !order.rider_id && !order.deliveryRider?.id)
      || (order.rider_id || order.deliveryRider?.id) === riderFilter;
    const matchesSource = sourceFilter === 'all' || (order.source || 'Website') === sourceFilter;
    const orderDate = new Date(order.createdAt);
    const orderDateKey = Number.isNaN(orderDate.getTime()) ? '' : orderDate.toISOString().slice(0, 10);
    const matchesDate = (!dateFrom || orderDateKey >= dateFrom) && (!dateTo || orderDateKey <= dateTo);
    return matchesFilter && matchesPayment && matchesStatus && matchesRider && matchesSource && matchesDate
      && (!normalizedSearch || orderSearchIndex.get(order.id)?.includes(normalizedSearch));
  }), [
    dateFrom,
    dateTo,
    normalizedSearch,
    orderFilter,
    orderSearchIndex,
    paymentFilter,
    riderFilter,
    sorted,
    sourceFilter,
    statusFilter,
  ]);
  const selectedOrder = useMemo(() => detailsOpen
    ? visibleOrders.find((order) => order.id === selectedOrderId) || visibleOrders[0] || null
    : null, [detailsOpen, selectedOrderId, visibleOrders]);
  const assignedRider = useMemo(() => selectedOrder
    ? riders.find((rider) => rider.id === (selectedOrder.rider_id || selectedOrder.deliveryRider?.id)) || selectedOrder.deliveryRider
    : null, [riders, selectedOrder]);

  useEffect(() => {
    setStatusDraft(selectedOrder?.status || '');
    setRiderDraft(selectedOrder?.deliveryRider?.id || selectedOrder?.rider_id || '');
    setPaymentStatusDraft(selectedOrder?.paymentStatus || 'pending');
    setRemainingDueDraft(String(selectedOrder?.remainingDue ?? selectedOrder?.total ?? 0));
  }, [selectedOrder?.id, selectedOrder?.status, selectedOrder?.rider_id, selectedOrder?.deliveryRider?.id, selectedOrder?.paymentStatus, selectedOrder?.remainingDue]);

  const surfaceClass = isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#151515]';
  const mainTextClass = isLight ? 'text-gray-900' : 'text-white';
  const mutedTextClass = isLight ? 'text-gray-500' : 'text-gray-400';
  const statusClass = (status) => {
    if (['delivered', 'confirmed'].includes(status)) return 'bg-emerald-500/10 text-emerald-600';
    if (['preparing', 'out_for_delivery', 'picked_up'].includes(status)) return 'bg-blue-500/10 text-blue-600';
    if (['cancelled'].includes(status)) return 'bg-red-500/10 text-red-500';
    return 'bg-orange-500/10 text-orange-600';
  };
  const orderLabel = (order) => `#${order.order_number || String(order.id).slice(-8)}`;
  const dateTimeLabel = (value) => value
    ? new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '—';
  const orderItemCount = (order) => (order.items || []).reduce((count, item) => count + Number(item.quantity || 0), 0);
  const sourceOptions = useMemo(() => [...new Set(sorted.map((order) => order.source || 'Website'))], [sorted]);
  const selectedOrderIdSet = useMemo(() => new Set(selectedOrderIds), [selectedOrderIds]);
  const visibleSelectedCount = useMemo(
    () => visibleOrders.reduce((count, order) => count + Number(selectedOrderIdSet.has(order.id)), 0),
    [selectedOrderIdSet, visibleOrders],
  );
  const exportOrders = () => {
    const exportSet = visibleSelectedCount
      ? visibleOrders.filter((order) => selectedOrderIdSet.has(order.id))
      : visibleOrders;
    if (!exportSet.length) return;
    const columns = ['Order ID', 'Customer', 'Mobile phone', 'Alternative phone', 'Items', 'Total', 'Payment', 'Order status', 'Source', 'Rider', 'Created'];
    const rows = exportSet.map((order) => [
      orderLabel(order),
      order.customer_name || '',
      order.customer_phone || '',
      order.alternative_phone || '',
      orderItemCount(order),
      Number(order.total || 0).toFixed(2),
      order.paymentStatus || 'pending',
      order.status || '',
      order.source || 'Website',
      order.deliveryRider?.name || '',
      order.createdAt || '',
    ]);
    const csv = [columns, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `jhyaap-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-4 animate-fade-in">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/10 text-orange-500"><ShoppingBag className="h-4 w-4" /></span>
            <h1 className={`font-display text-2xl font-bold tracking-tight ${mainTextClass}`}>Orders</h1>
          </div>
          <p className={`mt-1 text-xs sm:text-sm ${mutedTextClass}`}>Manage incoming orders from the store and customer channels.</p>
        </div>
        <button
          onClick={fetchOrders}
          disabled={refreshing}
          className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors ${
            isLight ? 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50' : 'border-white/10 bg-white/[0.03] text-gray-300 hover:bg-white/5'
          }`}
          aria-label="Refresh orders"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </header>

      <AdminWorkflowLinks items={[
        { label: 'Assign delivery', path: 'delivery', permission: 'riders:read' },
        { label: 'Settle rider COD', path: 'settlements', anyPermission: ['reports:read', 'finance:write'] },
        { label: 'Review revenue', path: 'revenue', permission: 'reports:read' },
      ]} />
      {pageError && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{pageError}</p>}
      {saveMessage && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-600">{saveMessage}</p>}

      <div className={`overflow-hidden rounded-xl border shadow-sm ${surfaceClass}`}>
        <div className={`flex gap-1 overflow-x-auto border-b px-2 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${isLight ? 'border-gray-200' : 'border-white/10'}`} role="tablist" aria-label="Filter orders by status">
          {ORDER_FILTERS.map((filter) => {
            const count = filter.id === 'all'
              ? orders.length
              : orders.filter((order) => getOrderStage(order.status) === filter.id).length;
            const selected = orderFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => { setOrderFilter(filter.id); setSelectedOrderId(null); setDetailsOpen(true); setSaveMessage(''); }}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition-colors sm:px-4 ${
                  selected
                    ? 'border-orange-500 text-orange-600'
                    : `border-transparent ${isLight ? 'text-gray-500 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`
                }`}
              >
                {filter.label}
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${selected ? 'bg-orange-500/10 text-orange-600' : isLight ? 'bg-gray-100 text-gray-500' : 'bg-white/5 text-gray-400'}`}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="grid min-w-0 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className={`min-w-0 xl:border-r ${isLight ? 'xl:border-gray-200' : 'xl:border-white/10'}`}>
            <div className={`flex flex-wrap items-center gap-2 border-b p-3 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
              <label className={`flex h-10 min-w-[180px] flex-1 items-center gap-2 rounded-lg border px-3 sm:max-w-sm ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                <Search className={`h-4 w-4 shrink-0 ${mutedTextClass}`} />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search order, customer, phone..."
                  aria-label="Search orders"
                  className={`w-full bg-transparent text-xs outline-none ${mainTextClass} ${isLight ? 'placeholder:text-gray-400' : 'placeholder:text-gray-500'}`}
                />
              </label>
              <label className="relative">
                <span className="sr-only">Filter by payment status</span>
                <select
                  aria-label="Filter by payment status"
                  value={paymentFilter}
                  onChange={(event) => setPaymentFilter(event.target.value)}
                  className={`h-10 rounded-lg border px-3 pr-7 text-xs ${isLight ? 'border-gray-200 bg-white text-gray-700' : 'border-white/10 bg-[#17191f] text-gray-300'}`}
                >
                  <option value="all">All payments</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Unpaid / under review</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              </label>
              <label className="relative">
                <span className="sr-only">Filter by order status</span>
                <select
                  aria-label="Filter by order status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className={`h-10 rounded-lg border px-3 pr-7 text-xs capitalize ${isLight ? 'border-gray-200 bg-white text-gray-700' : 'border-white/10 bg-[#17191f] text-gray-300'}`}
                >
                  <option value="all">All statuses</option>
                  {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              </label>
              <label className="relative">
                <span className="sr-only">Filter by rider</span>
                <select
                  aria-label="Filter by rider"
                  value={riderFilter}
                  onChange={(event) => setRiderFilter(event.target.value)}
                  className={`h-10 max-w-40 rounded-lg border px-3 pr-7 text-xs ${isLight ? 'border-gray-200 bg-white text-gray-700' : 'border-white/10 bg-[#17191f] text-gray-300'}`}
                >
                  <option value="all">All riders</option>
                  <option value="unassigned">Unassigned</option>
                  {riders.map((rider) => <option key={rider.id} value={rider.id}>{rider.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              </label>
              <label className="relative">
                <span className="sr-only">Filter by order source</span>
                <select
                  aria-label="Filter by order source"
                  value={sourceFilter}
                  onChange={(event) => setSourceFilter(event.target.value)}
                  className={`h-10 rounded-lg border px-3 pr-7 text-xs ${isLight ? 'border-gray-200 bg-white text-gray-700' : 'border-white/10 bg-[#17191f] text-gray-300'}`}
                >
                  <option value="all">All sources</option>
                  {sourceOptions.map((source) => <option key={source} value={source}>{source}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              </label>
              <label className={`flex h-10 items-center gap-2 rounded-lg border px-2.5 text-[10px] ${isLight ? 'border-gray-200 bg-white text-gray-500' : 'border-white/10 bg-[#17191f] text-gray-400'}`}>
                From
                <input aria-label="Orders from date" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className={`w-[120px] bg-transparent text-xs ${mainTextClass}`} />
              </label>
              <label className={`flex h-10 items-center gap-2 rounded-lg border px-2.5 text-[10px] ${isLight ? 'border-gray-200 bg-white text-gray-500' : 'border-white/10 bg-[#17191f] text-gray-400'}`}>
                To
                <input aria-label="Orders to date" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className={`w-[120px] bg-transparent text-xs ${mainTextClass}`} />
              </label>
              <button
                type="button"
                onClick={exportOrders}
                disabled={!visibleOrders.length}
                className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${isLight ? 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50' : 'border-white/10 bg-white/[0.03] text-gray-300 hover:bg-white/5'}`}
              >
                <Download className="h-3.5 w-3.5" />
                Export {visibleSelectedCount ? `(${visibleSelectedCount})` : ''}
              </button>
              {canUpdateOrders && visibleSelectedCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleDeleteOrders(
                    visibleOrders.filter((order) => selectedOrderIdSet.has(order.id)),
                  )}
                  disabled={deletingOrderIds.length > 0}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-red-500/30 px-3 text-xs font-semibold text-red-500 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deletingOrderIds.length > 0 ? 'Deleting…' : `Delete (${visibleSelectedCount})`}
                </button>
              )}
            </div>

            {sorted.length === 0 ? (
              <div className={`px-4 py-16 text-center ${mutedTextClass}`}>
                <Package className="mx-auto mb-3 h-8 w-8 opacity-40" />
                <p className="text-sm font-semibold">No orders yet</p>
                <p className="mt-1 text-xs">New orders will appear here.</p>
              </div>
            ) : visibleOrders.length === 0 ? (
              <div className={`px-4 py-12 text-center text-sm ${mutedTextClass}`}>No orders match this search and status filter.</div>
            ) : (
              <>
                <div className={`flex items-center justify-between gap-2 px-3 py-2 text-[11px] ${mutedTextClass}`}>
                  <span aria-live="polite">Showing {visibleOrders.length} of {sorted.length} orders</span>
                  <span className="hidden sm:inline">{liveOrders.length} live deliveries</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1040px] border-collapse text-left">
                    <thead className={isLight ? 'bg-gray-50 text-gray-500' : 'bg-white/[0.025] text-gray-400'}>
                      <tr className="text-[10px] font-semibold uppercase tracking-wide">
                        <th className="px-3 py-2.5 font-semibold">
                          <input
                            type="checkbox"
                            aria-label="Select all visible orders"
                            checked={visibleOrders.length > 0 && visibleSelectedCount === visibleOrders.length}
                            onChange={(event) => {
                              const visibleIds = visibleOrders.map((order) => order.id);
                              setSelectedOrderIds((current) => event.target.checked
                                ? [...new Set([...current, ...visibleIds])]
                                : current.filter((id) => !visibleIds.includes(id)));
                            }}
                            className="accent-orange-500"
                          />
                        </th>
                        <th className="px-3 py-2.5 font-semibold">Order ID</th>
                        <th className="px-3 py-2.5 font-semibold">Customer</th>
                        <th className="px-3 py-2.5 font-semibold">Items</th>
                        <th className="px-3 py-2.5 font-semibold">Total</th>
                        <th className="px-3 py-2.5 font-semibold">Payment</th>
                        <th className="px-3 py-2.5 font-semibold">Status</th>
                        <th className="px-3 py-2.5 font-semibold">Source</th>
                        <th className="px-3 py-2.5 font-semibold">Rider</th>
                        <th className="px-3 py-2.5 font-semibold">Time</th>
                        <th className="px-3 py-2.5 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleOrders.map((order) => {
                        const selected = selectedOrder?.id === order.id;
                        return (
                          <tr
                            key={order.id}
                            onClick={() => { setSelectedOrderId(order.id); setDetailsOpen(true); setSaveMessage(''); }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setSelectedOrderId(order.id);
                                setDetailsOpen(true);
                                setSaveMessage('');
                              }
                            }}
                            tabIndex={0}
                            aria-selected={selected}
                            className={`cursor-pointer border-t text-xs transition-colors ${isLight ? 'border-gray-100 hover:bg-orange-50/50' : 'border-white/[0.06] hover:bg-white/[0.03]'} ${selected ? isLight ? 'bg-orange-50/70' : 'bg-orange-500/[0.07]' : ''}`}
                          >
                            <td className="px-3 py-3" onClick={(event) => event.stopPropagation()}>
                              <input
                                type="checkbox"
                                aria-label={`Select order ${orderLabel(order)}`}
                                checked={selectedOrderIdSet.has(order.id)}
                                onChange={(event) => setSelectedOrderIds((current) => event.target.checked
                                  ? [...current, order.id]
                                  : current.filter((id) => id !== order.id))}
                                className="accent-orange-500"
                              />
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-mono font-semibold text-[#C9A84C]">{orderLabel(order)}</p>
                              <p className={`mt-0.5 max-w-24 truncate text-[9px] ${mutedTextClass}`}>{order.id}</p>
                            </td>
                            <td className="px-3 py-3">
                              <p className={`max-w-28 truncate font-semibold ${mainTextClass}`}>{order.customer_name || 'Unknown customer'}</p>
                              <p className={`mt-0.5 max-w-28 truncate text-[10px] ${mutedTextClass}`}>{order.customer_phone || '—'}</p>
                              {order.alternative_phone && <p className={`max-w-28 truncate text-[10px] ${mutedTextClass}`}>Alt: {order.alternative_phone}</p>}
                            </td>
                            <td className={`px-3 py-3 ${mutedTextClass}`}>{orderItemCount(order)} items</td>
                            <td className={`px-3 py-3 font-semibold ${mainTextClass}`}>Rs {Number(order.total || 0).toLocaleString()}</td>
                            <td className="px-3 py-3">
                              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${getPaymentStatusClass(order.paymentStatus)}`}>
                                {getPaymentStatusLabel(order.paymentStatus)}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold capitalize ${statusClass(order.status)}`}>{String(order.status || 'new').replace(/_/g, ' ')}</span>
                            </td>
                            <td className={`px-3 py-3 text-[10px] ${mutedTextClass}`}>{order.source || 'Website'}</td>
                            <td className={`px-3 py-3 text-[10px] ${mutedTextClass}`}>{order.deliveryRider?.name || 'Unassigned'}</td>
                            <td className={`whitespace-nowrap px-3 py-3 text-[10px] ${mutedTextClass}`}>{dateTimeLabel(order.createdAt)}</td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(event) => { event.stopPropagation(); setSelectedOrderId(order.id); setDetailsOpen(true); setSaveMessage(''); }}
                                  aria-label={`View order ${orderLabel(order)}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-orange-500/30 px-2 py-1 text-[10px] font-semibold text-orange-600 hover:bg-orange-500/10"
                                >
                                  <Eye className="h-3 w-3" /> View
                                </button>
                                {canUpdateOrders && (
                                  <button
                                    type="button"
                                    onClick={(event) => { event.stopPropagation(); handleDeleteOrders([order]); }}
                                    disabled={deletingOrderIds.length > 0}
                                    aria-label={`Delete order ${orderLabel(order)}`}
                                    className="inline-flex items-center rounded-md border border-red-500/30 p-1.5 text-red-500 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {selectedOrder ? (
            <aside className={`min-w-0 border-t p-3 sm:p-4 xl:border-l xl:border-t-0 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#13151a]'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className={`text-sm font-bold ${mainTextClass}`}>Order {orderLabel(selectedOrder)}</h2>
                    <span className={`rounded-full px-2 py-1 text-[9px] font-bold capitalize ${statusClass(selectedOrder.status)}`}>{String(selectedOrder.status || 'new').replace(/_/g, ' ')}</span>
                  </div>
                  <p className={`mt-1 text-[10px] ${mutedTextClass}`}>Placed at {dateTimeLabel(selectedOrder.createdAt)}</p>
                </div>
                <button type="button" onClick={() => setDetailsOpen(false)} aria-label="Close order details" className={`rounded-md p-1 ${mutedTextClass} hover:bg-black/5`}>
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                {canUpdateOrders && (
                  <label className="col-span-2">
                    <span className={`mb-1 block text-[9px] font-bold uppercase tracking-wide ${mutedTextClass}`}>Update status</span>
                    <select
                      value={statusDraft}
                      disabled={updatingOrderId === selectedOrder.id}
                      onChange={(event) => { setStatusDraft(event.target.value); setSaveMessage(''); }}
                      className={`h-9 w-full rounded-lg border px-2 text-xs capitalize ${isLight ? 'border-gray-200 bg-white text-gray-800' : 'border-white/10 bg-[#1a1d23] text-gray-100'}`}
                    >
                      {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(selectedOrder, statusDraft)}
                      disabled={updatingOrderId === selectedOrder.id || statusDraft === selectedOrder.status}
                      className="mt-2 h-9 w-full rounded-lg bg-orange-500 px-3 text-xs font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {updatingOrderId === selectedOrder.id ? 'Saving status…' : 'Save status'}
                    </button>
                  </label>
                )}
                {canUpdateOrders
                  && selectedOrder.rider_id
                  && ['pending', 'confirmed', 'preparing', 'accepted'].includes(selectedOrder.status)
                  && (
                    <div className="col-span-2 grid grid-cols-2 gap-2">
                      {selectedOrder.status !== 'accepted' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(selectedOrder, 'accepted')}
                          disabled={updatingOrderId === selectedOrder.id}
                          className="h-9 rounded-lg bg-emerald-600 px-2 text-[11px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Approve assignment
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeclineAssignment(selectedOrder)}
                        disabled={updatingOrderId === selectedOrder.id}
                        className="h-9 rounded-lg border border-red-500/30 px-2 text-[11px] font-semibold text-red-500 transition hover:bg-red-500/10 disabled:opacity-50"
                      >
                        Decline assignment
                      </button>
                    </div>
                  )}
                {selectedOrder.customer_phone && (
                  <a href={`tel:${selectedOrder.customer_phone}`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-2 text-[11px] font-semibold text-white">
                    <Phone className="h-3.5 w-3.5" /> Contact customer
                  </a>
                )}
                {selectedOrder.alternative_phone && (
                  <a href={`tel:${selectedOrder.alternative_phone}`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-2 text-[11px] font-semibold text-white">
                    <Phone className="h-3.5 w-3.5" /> Contact alternative
                  </a>
                )}
                {selectedOrder.delivery_location_url && (
                  <a href={selectedOrder.delivery_location_url} target="_blank" rel="noreferrer" className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-semibold ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-200'}`}>
                    <MapPin className="h-3.5 w-3.5" /> View map
                  </a>
                )}
                {canUpdateOrders && (
                  <button
                    type="button"
                    onClick={() => handleDeleteOrders([selectedOrder])}
                    disabled={deletingOrderIds.length > 0}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-red-500/30 px-2 text-[11px] font-semibold text-red-500 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete order
                  </button>
                )}
              </div>

              <section className={`mt-4 border-t pt-3 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                <h3 className={`flex items-center gap-2 text-xs font-bold ${mainTextClass}`}><CircleUserRound className="h-4 w-4 text-[#C9A84C]" /> Customer details</h3>
                <p className={`mt-2 text-xs font-semibold ${mainTextClass}`}>{selectedOrder.customer_name || 'Unknown customer'}</p>
                <p className={`mt-0.5 text-[10px] ${mutedTextClass}`}>Mobile: {selectedOrder.customer_phone || 'Phone unavailable'}</p>
                {selectedOrder.alternative_phone && (
                  <p className={`mt-0.5 text-[10px] ${mutedTextClass}`}>Alternative: {selectedOrder.alternative_phone}</p>
                )}
                <p className={`mt-1 text-[10px] leading-relaxed ${mutedTextClass}`}>{selectedOrder.delivery_address || 'Delivery address unavailable'}</p>
                <div className={`mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] ${mutedTextClass}`}>
                  <span>Source: {selectedOrder.source || 'Website'}</span>
                  <span>Rider: {selectedOrder.deliveryRider?.name || 'Unassigned'}</span>
                </div>
              </section>

              <section className={`mt-4 border-t pt-3 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                <div className="flex items-center justify-between">
                  <h3 className={`flex items-center gap-2 text-xs font-bold ${mainTextClass}`}><Package className="h-4 w-4 text-[#C9A84C]" /> Order items</h3>
                  <span className={`text-[10px] ${mutedTextClass}`}>{orderItemCount(selectedOrder)} items</span>
                </div>
                <ul className="mt-2 space-y-2">
                  {(selectedOrder.items || []).map((item, index) => (
                    <li key={item.product_id || item.product?.id || index} className="flex items-center justify-between gap-2">
                      <span className={`min-w-0 truncate text-[10px] ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{item.name || item.product?.name || 'Product'} <span className={mutedTextClass}>× {item.quantity}</span></span>
                      <span className={`shrink-0 text-[10px] font-medium ${mainTextClass}`}>Rs {(Number(item.price ?? item.product?.price ?? 0) * Number(item.quantity || 0)).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
                <div className={`mt-3 space-y-1.5 border-t pt-2 text-[10px] ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                  <div className={`flex justify-between ${mutedTextClass}`}><span>Subtotal</span><span>Rs {Number(selectedOrder.subtotal || 0).toLocaleString()}</span></div>
                  <div className={`flex justify-between ${mutedTextClass}`}><span>Delivery fee</span><span>Rs {Number(selectedOrder.deliveryFee || 0).toLocaleString()}</span></div>
                  {Number(selectedOrder.discount || 0) > 0 && <div className="flex justify-between text-emerald-600"><span>Discount</span><span>- Rs {Number(selectedOrder.discount).toLocaleString()}</span></div>}
                  <div className={`flex justify-between border-t pt-2 font-bold ${isLight ? 'border-gray-100 text-gray-900' : 'border-white/10 text-white'}`}><span>Total amount</span><span>Rs {Number(selectedOrder.total || 0).toLocaleString()}</span></div>
                </div>
              </section>

              <section className={`mt-4 border-t pt-3 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className={`flex items-center gap-2 text-xs font-bold ${mainTextClass}`}><ShieldCheck className="h-4 w-4 text-[#C9A84C]" /> Payment information</h3>
                  <span className={`rounded-full px-2 py-1 text-[9px] font-bold capitalize ${getPaymentStatusClass(selectedOrder.paymentStatus)}`}>
                    {getPaymentStatusLabel(selectedOrder.paymentStatus)}
                  </span>
                </div>
                <p className={`mt-2 text-[10px] capitalize ${mutedTextClass}`}>{String(selectedOrder.paymentMethod || 'cod').replace(/_/g, ' ')}{selectedOrder.deliveryFeePaymentMethod ? ` · delivery via ${selectedOrder.deliveryFeePaymentMethod}` : ''}</p>
                <div className={`mt-2 space-y-1.5 rounded-lg border p-2.5 text-[10px] ${isLight ? 'border-gray-100 bg-gray-50' : 'border-white/[0.06] bg-white/[0.02]'}`}>
                  <div className={`flex justify-between ${mutedTextClass}`}>
                    <span>Customer claimed</span>
                    <span className={mainTextClass}>{selectedOrder.paymentScreenshot
                      ? `Rs ${(selectedOrder.paymentMethod === 'cod' ? Number(selectedOrder.deliveryFee || 0) : Number(selectedOrder.total || 0)).toLocaleString()}`
                      : 'Not provided'}</span>
                  </div>
                  <div className={`flex justify-between ${mutedTextClass}`}>
                    <span>Verified amount</span>
                    <span className={mainTextClass}>Rs {Math.max(0, Number(selectedOrder.total || 0) - Number(selectedOrder.remainingDue ?? selectedOrder.total ?? 0)).toLocaleString()}</span>
                  </div>
                  <div className={`flex justify-between border-t pt-1.5 font-semibold ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-200'}`}>
                    <span>Remaining balance</span>
                    <span>Rs {Number(selectedOrder.remainingDue ?? selectedOrder.total ?? 0).toLocaleString()}</span>
                  </div>
                </div>
                {selectedOrder.paymentScreenshot && (
                  <div className={`mt-2 rounded-lg border p-2 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-white/[0.03]'}`}>
                    <button
                      type="button"
                      onClick={() => handleViewPaymentScreenshot(selectedOrder.paymentScreenshot)}
                      className={`flex items-center justify-between text-[10px] ${mainTextClass}`}
                    >
                      <span className="flex items-center gap-2"><ExternalLink className="h-3.5 w-3.5 text-orange-500" /> View payment screenshot</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-orange-500" />
                    </button>
                    {canWritePayments && (
                      <button
                        type="button"
                        onClick={() => handleVerifyPayment(selectedOrder)}
                        disabled={savingPayment}
                        className="mt-2 h-8 w-full rounded-md bg-emerald-600 px-2 text-[10px] font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingPayment ? 'Submitting…' : 'Send payment proof for review'}
                      </button>
                    )}
                  </div>
                )}
                {canWritePayments && (
                  <div className={`mt-3 space-y-2 rounded-lg border p-3 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-white/[0.03]'}`}>
                    <label className="block">
                      <span className={`mb-1 block text-[9px] font-bold uppercase tracking-wide ${mutedTextClass}`}>Payment status</span>
                      <select
                        value={paymentStatusDraft}
                        disabled={savingPayment}
                        onChange={(event) => {
                          setPaymentStatusDraft(event.target.value);
                          setSaveMessage('');
                        }}
                        className={`h-9 w-full rounded-lg border px-2 text-xs capitalize ${isLight ? 'border-gray-200 bg-white text-gray-800' : 'border-white/10 bg-[#1a1d23] text-gray-100'}`}
                      >
                        {['pending', 'delivery_fee_verification_pending', 'under_review', 'paid'].map((status) => (
                          <option key={status} value={status} disabled={status === 'paid'}>{getPaymentStatusLabel(status)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className={`mb-1 block text-[9px] font-bold uppercase tracking-wide ${mutedTextClass}`}>Remaining due (Rs)</span>
                      <input
                        type="number"
                        min="0"
                        max={Number(selectedOrder.total || 0)}
                        step="0.01"
                        value={remainingDueDraft}
                        disabled={savingPayment}
                        onChange={(event) => { setRemainingDueDraft(event.target.value); setSaveMessage(''); }}
                        className={`h-9 w-full rounded-lg border px-2 text-xs ${isLight ? 'border-gray-200 bg-white text-gray-800' : 'border-white/10 bg-[#1a1d23] text-gray-100'}`}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handlePaymentSave(selectedOrder)}
                      disabled={savingPayment || (paymentStatusDraft === selectedOrder.paymentStatus && Number(remainingDueDraft) === Number(selectedOrder.remainingDue))}
                      className="h-9 w-full rounded-lg bg-orange-500 px-3 text-xs font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {savingPayment ? 'Saving payment…' : 'Save payment details'}
                    </button>
                    <a href={adminPath('payments')} className="block text-center text-[10px] font-semibold text-[#C9A84C] underline">
                      Final verification and rejection are handled in Payments & COD
                    </a>
                  </div>
                )}
              </section>

              <section className={`mt-4 border-t pt-3 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                <h3 className={`flex items-center gap-2 text-xs font-bold ${mainTextClass}`}><Truck className="h-4 w-4 text-[#C9A84C]" /> Rider assignment</h3>
                <p className={`mt-2 text-[10px] ${mutedTextClass}`}>
                  {assignedRider?.name || 'No rider assigned'}
                  {' · '}
                  {assignedRider?.status ? String(assignedRider.status).replace(/_/g, ' ') : 'Duty status unavailable'}
                  {' · ETA '}
                  {selectedOrder.estimated_delivery_at ? dateTimeLabel(selectedOrder.estimated_delivery_at) : 'not set'}
                </p>
                {canUpdateOrders ? (
                  <div>
                    <select
                      value={riderDraft}
                      disabled={assigningRider}
                      onChange={(event) => { setRiderDraft(event.target.value); setSaveMessage(''); }}
                      className={`mt-2 h-9 w-full rounded-lg border px-2 text-xs ${isLight ? 'border-gray-200 bg-white text-gray-800' : 'border-white/10 bg-[#1a1d23] text-gray-100'}`}
                    >
                      <option value="">Select a rider</option>
                      {selectedOrder.deliveryRider?.id
                        && !riders.some((rider) => rider.id === selectedOrder.deliveryRider.id)
                        && <option value={selectedOrder.deliveryRider.id}>{selectedOrder.deliveryRider.name} · Currently assigned</option>}
                      {riders.map((rider) => <option key={rider.id} value={rider.id}>{rider.name} · {rider.phone_number || 'No phone'}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleAssignRider(selectedOrder, riderDraft)}
                      disabled={!riderDraft || riderDraft === (selectedOrder.deliveryRider?.id || selectedOrder.rider_id) || assigningRider}
                      className="mt-2 h-9 w-full rounded-lg border border-[#C9A84C]/50 bg-[#C9A84C]/10 px-3 text-xs font-semibold text-[#C9A84C] transition hover:bg-[#C9A84C]/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {assigningRider ? 'Assigning rider…' : 'Save rider assignment'}
                    </button>
                  </div>
                ) : <p className={`mt-2 text-[10px] ${mutedTextClass}`}>{selectedOrder.deliveryRider?.name || 'No rider assigned'} · View-only access</p>}
              </section>

              <section className={`mt-4 border-t pt-3 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                <button
                  type="button"
                  onClick={() => setTrackingOrderId(trackingOrderId === selectedOrder.id ? null : selectedOrder.id)}
                  aria-expanded={trackingOrderId === selectedOrder.id}
                  className={`flex w-full items-center justify-between text-left text-xs font-bold ${mainTextClass}`}
                >
                  <span className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#C9A84C]" /> Delivery timeline</span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${trackingOrderId === selectedOrder.id ? 'rotate-180' : ''}`} />
                </button>
                {trackingOrderId === selectedOrder.id && (
                  <div className="mt-3">
                    {selectedOrder.status === 'cancelled' ? (
                      <p className="text-xs font-semibold text-red-500">Order cancelled</p>
                    ) : (
                      <ol className="space-y-2">
                        {ORDER_TRACKING_STEPS.map((step) => {
                          const currentStatus = selectedOrder.status === 'picked_up' ? 'out_for_delivery' : selectedOrder.status === 'accepted' ? 'confirmed' : selectedOrder.status;
                          const stepIndex = ORDER_TRACKING_STEPS.indexOf(step);
                          const currentIndex = ORDER_TRACKING_STEPS.indexOf(currentStatus);
                          const complete = currentIndex >= 0 && stepIndex <= currentIndex;
                          return <li key={step} className={`flex items-center gap-2 text-[10px] capitalize ${complete ? 'text-orange-600' : mutedTextClass}`}><span className={`h-2 w-2 rounded-full ${complete ? 'bg-orange-500' : 'bg-gray-300'}`} />{step.replace(/_/g, ' ')}</li>;
                        })}
                      </ol>
                    )}
                    {['out_for_delivery', 'picked_up'].includes(selectedOrder.status) && selectedOrder.deliveryRider
                      ? <div className="mt-3"><LiveOrderTrackingPanel order={selectedOrder} viewer="admin" compact /></div>
                      : <p className={`mt-2 text-[10px] ${mutedTextClass}`}>Live GPS is available after a rider starts delivery.</p>}
                  </div>
                )}
              </section>
            </aside>
          ) : (
            <div className={`hidden border-l p-8 text-center text-sm xl:block ${isLight ? 'border-gray-200 text-gray-500' : 'border-white/10 text-gray-400'}`}>
              Select an order to view its details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
