import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Banknote,
  Bell,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Eye,
  Gift,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Truck,
  Users,
  BarChart3,
} from 'lucide-react';
import { adminPath } from '@/lib/adminRoutes';
import { useCatalogStore } from '@/store/catalogStore';
import { useAuth } from '@/contexts/AuthContext';
import { useAdminNotifications } from '@/hooks/useAdminNotifications';
import { useThemeStore } from '@/store/themeStore';
import { hasAdminPermission } from '@/lib/adminPermissions';
import { getBackendCustomers, getBackendDailySales, getBackendOrders, getBackendRiders, getBackendSalesSummary } from '@/lib/backendAPI';
import FloatingNotification from '@/components/FloatingNotification';
import { requestNotificationPermission, showBrowserNotification } from '@/lib/notificationUtils';
import { sessionManager } from '@/lib/sessionManager';
import { BACKEND_API_URL } from '@/lib/backendBaseUrl';

const money = (value) => `Rs. ${Number(value || 0).toLocaleString()}`;
const getOrderNumber = (order) => order.order_number || order.orderNumber || String(order.id || '').slice(0, 8).toUpperCase();
const getOrderDate = (order) => order.created_at || order.createdAt;

function Card({ children, className = '', isLight = true }) {
  return (
    <section className={`rounded-md border shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${
      isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-[#181a1f]'
    } ${className}`}>
      {children}
    </section>
  );
}

function MetricCard({ label, value, note, icon: Icon, tone, isLight }) {
  return (
    <Card isLight={isLight} className="min-w-0 p-3.5">
      <div className="flex items-start gap-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`truncate text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{label}</p>
          <p className={`mt-0.5 truncate text-xl font-bold leading-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>{value}</p>
          <p className={`mt-1 truncate text-[9px] ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>{note}</p>
        </div>
      </div>
    </Card>
  );
}

function PanelTitle({ icon: Icon, title, action, isLight }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className={`flex items-center gap-2 text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
        <Icon className="h-3.5 w-3.5 text-[#ff4e1f]" /> {title}
      </h2>
      {action}
    </div>
  );
}

function RevenueChart({ data, isLight }) {
  const width = 560;
  const height = 180;
  const values = data.map((item) => Number(item.revenue || 0));
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => ({
    x: 46 + (index * (width - 72)) / Math.max(values.length - 1, 1),
    y: height - 28 - (value / max) * (height - 50),
  }));
  const line = points.map((point) => `${point.x},${point.y}`).join(' ');
  const area = points.length ? `46,${height - 28} ${line} ${points.at(-1).x},${height - 28}` : '';

  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[150px] w-full overflow-visible" role="img" aria-label="Revenue trend chart">
        <defs>
          <linearGradient id="revenue-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#ff4e1f" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#ff4e1f" stopOpacity="0.015" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((row) => {
          const y = 16 + row * 42;
          return <g key={row}>
            <line x1="46" x2={width - 12} y1={y} y2={y} stroke={isLight ? '#e8edf3' : '#30343b'} strokeDasharray="3 4" />
            <text x="0" y={y + 3} fill={isLight ? '#94a3b8' : '#64748b'} fontSize="9">{money((max * (3 - row)) / 3).replace('Rs. ', '')}</text>
          </g>;
        })}
        {points.length > 1 && <polygon points={area} fill="url(#revenue-fill)" />}
        {points.length > 1 && <polyline points={line} fill="none" stroke="#ff4e1f" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {points.map((point, index) => <g key={data[index]?.date || index}>
          <circle cx={point.x} cy={point.y} r="3" fill="#ff4e1f" stroke="white" strokeWidth="1.5" />
          <text x={point.x} y={height - 7} textAnchor="middle" fill={isLight ? '#64748b' : '#94a3b8'} fontSize="8">
            {new Date(`${data[index]?.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </text>
        </g>)}
      </svg>
      {!data.length && <p className="py-10 text-center text-xs text-slate-400">Revenue data is not available for this period.</p>}
    </div>
  );
}

function OrdersChart({ data, isLight }) {
  const width = 380;
  const height = 180;
  const max = Math.max(...data.map((item) => Number(item.orders || 0)), 1);
  const slot = (width - 28) / Math.max(data.length, 1);
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[150px] w-full" role="img" aria-label="Daily order volume bar chart">
        {[0, 1, 2, 3].map((row) => {
          const y = 15 + row * 40;
          return <g key={row}>
            <line x1="24" x2={width - 4} y1={y} y2={y} stroke={isLight ? '#e8edf3' : '#30343b'} strokeDasharray="3 4" />
            <text x="2" y={y + 3} fill={isLight ? '#94a3b8' : '#64748b'} fontSize="8">{Math.round((max * (3 - row)) / 3)}</text>
          </g>;
        })}
        {data.map((item, index) => {
          const barHeight = (Number(item.orders || 0) / max) * 112;
          const x = 26 + index * slot + slot * 0.25;
          return <g key={item.date || index}>
            <rect x={x} y={145 - barHeight} width={Math.max(slot * 0.5, 6)} height={barHeight} rx="2" fill="#ff4e1f" />
            <text x={x + slot * 0.25} y="166" textAnchor="middle" fill={isLight ? '#64748b' : '#94a3b8'} fontSize="8">
              {new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </text>
          </g>;
        })}
      </svg>
      {!data.length && <p className="py-10 text-center text-xs text-slate-400">Order volume is not available for this period.</p>}
    </div>
  );
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const location = useLocation();
  const role = user?.role || '';
  const displayName = user?.name || 'Team member';
  const products = useCatalogStore((state) => state.products);
  const fetchProducts = useCatalogStore((state) => state.fetchProducts);
  const { newOrderCount, dismissNotifications } = useAdminNotifications();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const [period, setPeriod] = useState(7);
  const [orders, setOrders] = useState([]);
  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState({});
  const [riderCount, setRiderCount] = useState(0);
  const [customerCount, setCustomerCount] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [showNotification, setShowNotification] = useState(false);
  const [notificationData, setNotificationData] = useState({ title: '', message: '', type: 'info' });

  const canReadOrders = hasAdminPermission(role, 'orders:read');
  const canReadReports = hasAdminPermission(role, 'reports:read');
  const canReadRiders = hasAdminPermission(role, 'riders:read');
  const canReadCustomers = hasAdminPermission(role, 'customers:read');
  const canReadProducts = hasAdminPermission(role, 'products:read');
  const canManageInventory = hasAdminPermission(role, 'inventory:write');
  const canWriteProducts = hasAdminPermission(role, 'products:write');
  const canWriteOrders = hasAdminPermission(role, 'orders:write');
  const canManageMarketing = hasAdminPermission(role, 'marketing:write');
  const canManageFinance = hasAdminPermission(role, 'finance:write');

  const loadDashboard = async () => {
    setRefreshing(true);
    setLoadError('');
    const tasks = [];
    if (canReadOrders) tasks.push(getBackendOrders().then((rows) => setOrders(Array.isArray(rows) ? rows : [])));
    if (canReadReports) {
      tasks.push(getBackendSalesSummary(period).then((value) => setSummary(value || {})));
      tasks.push(getBackendDailySales(period).then((rows) => setSales(Array.isArray(rows) ? rows.slice().reverse() : [])));
    }
    if (canReadRiders) tasks.push(getBackendRiders().then((rows) => setRiderCount(Array.isArray(rows) ? rows.filter((rider) => rider.status === 'active').length : 0)));
    if (canReadCustomers) tasks.push(getBackendCustomers().then((rows) => setCustomerCount(Array.isArray(rows) ? rows.length : 0)));
    const results = await Promise.allSettled(tasks);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) {
      console.error('Some admin dashboard data could not be loaded:', failed.reason);
      setLoadError(failed.reason?.message || 'Some dashboard information could not be loaded.');
    }
    if (canReadProducts) await fetchProducts();
    setRefreshing(false);
  };

  useEffect(() => {
    loadDashboard();
  }, [period, role]);

  useEffect(() => {
    requestNotificationPermission();
  }, []);

  useEffect(() => {
    if (!canReadOrders) return undefined;
    const checkForNotifications = async () => {
      try {
        const token = localStorage.getItem('nightowl_admin_token');
        if (!token) {
          sessionManager.destroySession();
          return;
        }
        const response = await fetch(`${BACKEND_API_URL}/api/v1/notifications/admin`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.status === 401) {
          localStorage.removeItem('nightowl_admin_token');
          sessionManager.destroySession();
          return;
        }
        if (!response.ok) throw new Error(`Notification request failed with status ${response.status}`);
        const data = await response.json();
        const latest = data.notifications?.[0];
        if (latest && !latest.is_read) {
          setNotificationData({
            title: latest.title,
            message: latest.message,
            type: latest.type === 'rider_acceptance' ? 'rider' : 'order',
          });
          setShowNotification(true);
          showBrowserNotification(latest.title, latest.message, { onClick: () => window.focus() });
        }
      } catch (error) {
        console.error('Error checking admin notifications:', error);
      }
    };
    const interval = window.setInterval(checkForNotifications, 15000);
    return () => window.clearInterval(interval);
  }, [canReadOrders]);

  const pendingOrders = orders.filter((order) => !['delivered', 'cancelled'].includes(order.status));
  const completedOrders = orders.filter((order) => order.status === 'delivered');
  const unpaidOrders = orders.filter((order) => !['paid', 'completed', 'succeeded'].includes(String(order.payment_status || '').toLowerCase()));
  const lowStock = products.filter((product) => product.stockQuantity != null && Number(product.stockQuantity) <= 12)
    .sort((first, second) => Number(first.stockQuantity) - Number(second.stockQuantity))
    .slice(0, 5);
  const revenue = Number(summary.total_revenue || 0);
  const dateRange = useMemo(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - period + 1);
    const format = (date) => date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `${format(start)} – ${format(end)}`;
  }, [period]);
  const panelText = isLight ? 'text-slate-800' : 'text-slate-100';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const quickActions = [
    ...(canReadProducts ? [{ label: canWriteProducts ? 'Add product' : 'Browse products', path: canWriteProducts ? 'products/new' : 'products', icon: canWriteProducts ? Plus : Package }] : []),
    ...(canReadOrders ? [{ label: 'Work orders', path: 'orders', icon: ShoppingBag }] : []),
    ...(canReadRiders ? [{ label: 'Delivery team', path: 'delivery', icon: Truck }] : []),
    ...(canManageInventory ? [{ label: 'Check stock', path: 'inventory', icon: Package }] : []),
    ...(hasAdminPermission(role, 'inventory:write') ? [{ label: 'Order stock', path: 'suppliers', icon: Plus }] : []),
    ...(canWriteOrders ? [{ label: 'Record sale', path: 'sales-pos', icon: Banknote }] : []),
    ...(canManageFinance ? [{ label: 'COD settlement', path: 'settlements', icon: Banknote }] : []),
    ...(canReadReports ? [{ label: 'Revenue report', path: 'revenue', icon: BarChart3 }] : []),
    ...(canManageMarketing ? [{ label: 'Create promotion', path: 'flash-sale', icon: Gift }] : []),
    ...(hasAdminPermission(role, 'customers:read') ? [{ label: 'Customers', path: 'users', icon: Users }] : []),
  ];
  const metricCards = [
    ...(canReadOrders ? [
      { label: 'Total Orders', value: orders.length, note: 'Orders received', icon: ShoppingBag, tone: 'bg-orange-100 text-orange-600' },
      { label: 'Pending Orders', value: pendingOrders.length, note: 'Need processing', icon: Clock3, tone: 'bg-orange-100 text-orange-600' },
      { label: 'Completed Orders', value: completedOrders.length, note: 'Successfully delivered', icon: CheckCircle2, tone: 'bg-emerald-100 text-emerald-600' },
    ] : []),
    ...(canReadReports ? [{ label: 'Total Revenue', value: money(revenue), note: `Paid orders · last ${period} days`, icon: Banknote, tone: 'bg-amber-100 text-amber-600' }] : []),
    ...(canManageInventory ? [{ label: 'Low Stock Items', value: products.filter((product) => product.stockQuantity != null && Number(product.stockQuantity) <= 12).length, note: '12 or fewer units', icon: CircleAlert, tone: 'bg-red-100 text-red-600' }] : []),
    ...(canReadRiders ? [{ label: 'Active Riders', value: riderCount, note: 'Active rider accounts', icon: Truck, tone: 'bg-orange-100 text-orange-600' }] : []),
  ];
  const statusColor = (status) => {
    if (['delivered', 'paid', 'completed', 'succeeded'].includes(String(status).toLowerCase())) return 'bg-emerald-100 text-emerald-700';
    if (['cancelled'].includes(String(status).toLowerCase())) return 'bg-red-100 text-red-600';
    if (['preparing', 'out_for_delivery', 'picked_up'].includes(String(status).toLowerCase())) return 'bg-blue-100 text-blue-700';
    return 'bg-orange-100 text-orange-700';
  };

  return (
    <div className="mx-auto w-full max-w-[1700px] space-y-3.5 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className={`mb-1 flex items-center gap-1.5 text-[9px] ${mutedText}`}><span>⌂</span> Dashboard</p>
          <h1 className={`text-xl font-bold leading-tight ${panelText}`}>Dashboard</h1>
          <p className={`mt-1 text-[10px] ${mutedText}`}>{displayName} · {role.replace(/_/g, ' ')} workspace. Your actions and information are tailored to your role.</p>
        </div>
        <div className="flex items-center gap-2">
          <label className={`flex h-8 items-center gap-2 rounded-md border px-2.5 text-[10px] ${isLight ? 'border-slate-200 bg-white text-slate-600' : 'border-white/10 bg-white/5 text-slate-300'}`}>
            <CalendarDays className="h-3.5 w-3.5" />
            <span>{dateRange}</span>
            <select aria-label="Dashboard date range" value={period} onChange={(event) => setPeriod(Number(event.target.value))} className="max-w-12 bg-transparent text-[10px] outline-none">
              <option value={7}>7d</option>
              <option value={30}>30d</option>
              <option value={90}>90d</option>
            </select>
          </label>
          <button type="button" onClick={loadDashboard} disabled={refreshing} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[10px] ${isLight ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'}`}>
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {location.state?.accessDenied && <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">That section isn’t available for your role. Choose an available section from the menu or quick actions below.</p>}
      {loadError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{loadError}</p>}
      {canReadOrders && newOrderCount > 0 && (
        <div className="flex items-center justify-between rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
          <span className="flex items-center gap-2"><Bell className="h-4 w-4" /> {newOrderCount} new order{newOrderCount === 1 ? '' : 's'} received</span>
          <button type="button" onClick={dismissNotifications} className="text-[10px] font-semibold">Dismiss</button>
        </div>
      )}

      {metricCards.length > 0 && <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 2xl:grid-cols-6">
        {metricCards.map((metric) => <MetricCard key={metric.label} {...metric} isLight={isLight} />)}
      </div>}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.9fr)_minmax(230px,0.78fr)]">
        {canReadReports && <Card isLight={isLight} className="p-3.5">
          <PanelTitle icon={BarChart3} title="Revenue Overview" isLight={isLight} />
          <RevenueChart data={sales} isLight={isLight} />
        </Card>}
        {canReadOrders && <Card isLight={isLight} className="p-3.5">
          <PanelTitle icon={BarChart3} title="Order Volume" isLight={isLight} />
          <OrdersChart data={sales} isLight={isLight} />
        </Card>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <Card isLight={isLight} className="p-3.5">
            <PanelTitle icon={CircleAlert} title="Quick Actions" isLight={isLight} />
            {quickActions.length > 0
              ? <div className="mt-3 grid grid-cols-2 gap-1.5">
                {quickActions.map(({ label, path, icon: Icon }) => <Link key={path} to={adminPath(path)} className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-md border text-center text-[9px] font-medium transition hover:border-orange-300 hover:text-orange-600 ${isLight ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-300'}`}>
                  <Icon className="h-4 w-4 text-orange-500" /> {label}
                </Link>)}
              </div>
              : <p className={`mt-3 text-[10px] ${mutedText}`}>No quick actions are available for this role.</p>}
          </Card>
          <Card isLight={isLight} className="p-3.5">
            <PanelTitle icon={Bell} title="System Alerts" action={(canReadOrders || canManageInventory) && <Link to={adminPath(canReadOrders ? 'orders' : 'inventory')} className="text-[9px] text-orange-600">View all</Link>} isLight={isLight} />
            <div className="mt-3 space-y-2.5">
              {canManageInventory && lowStock.length > 0 && <div className="flex gap-2 text-[9px]"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" /><div><p className={panelText}>Low stock alert: {lowStock.length} products</p><p className={mutedText}>Review inventory levels</p></div></div>}
              {canReadOrders && pendingOrders.length > 0 && <div className="flex gap-2 text-[9px]"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" /><div><p className={panelText}>New orders awaiting action</p><p className={mutedText}>{pendingOrders.length} active orders to manage</p></div></div>}
              {canReadOrders && unpaidOrders.length > 0 && <div className="flex gap-2 text-[9px]"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" /><div><p className={panelText}>Payment verification pending</p><p className={mutedText}>{unpaidOrders.length} orders require review</p></div></div>}
              {(!canManageInventory || !lowStock.length) && (!canReadOrders || (!pendingOrders.length && !unpaidOrders.length)) && <p className={`text-[10px] ${mutedText}`}>No active alerts. Everything looks good.</p>}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(250px,0.8fr)]">
        {canReadOrders && <Card isLight={isLight} className="overflow-hidden">
          <div className={`flex items-center justify-between border-b px-3.5 py-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
            <PanelTitle icon={ShoppingBag} title="Recent Orders" isLight={isLight} />
            <Link to={adminPath('orders')} className="text-[9px] font-semibold text-orange-600 hover:text-orange-700">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[690px] text-left">
              <thead className={isLight ? 'bg-slate-50 text-slate-500' : 'bg-white/[0.03] text-slate-400'}>
                <tr className="text-[8px] font-semibold uppercase tracking-wide">
                  {['Order ID', 'Customer', 'Date & Time', 'Total Amount', 'Payment Status', 'Order Status', 'Rider', ''].map((header, index) => <th key={`${header}-${index}`} className="px-2.5 py-2 font-semibold">{header}</th>)}
                </tr>
              </thead>
              <tbody>
                {orders.slice().sort((first, second) => new Date(getOrderDate(second) || 0) - new Date(getOrderDate(first) || 0)).slice(0, 6).map((order) => (
                  <tr key={order.id} className={`border-t text-[9px] ${isLight ? 'border-slate-100 hover:bg-slate-50' : 'border-white/[0.06] hover:bg-white/[0.02]'}`}>
                    <td className="px-2.5 py-2.5 font-mono font-semibold text-slate-600">{getOrderNumber(order)}</td>
                    <td className={`max-w-28 truncate px-2.5 py-2.5 font-medium ${panelText}`}>{order.customer_name || 'Customer'}</td>
                    <td className={`whitespace-nowrap px-2.5 py-2.5 ${mutedText}`}>{getOrderDate(order) ? new Date(getOrderDate(order)).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'}</td>
                    <td className={`whitespace-nowrap px-2.5 py-2.5 font-semibold ${panelText}`}>{money(order.total)}</td>
                    <td className="px-2.5 py-2.5"><span className={`whitespace-nowrap rounded px-1.5 py-1 text-[8px] font-semibold ${statusColor(order.payment_status || 'pending')}`}>{String(order.payment_status || 'pending').replace(/_/g, ' ')}</span></td>
                    <td className="px-2.5 py-2.5"><span className={`whitespace-nowrap rounded px-1.5 py-1 text-[8px] font-semibold ${statusColor(order.status || 'pending')}`}>{String(order.status || 'pending').replace(/_/g, ' ')}</span></td>
                    <td className={`px-2.5 py-2.5 ${mutedText}`}>{order.delivery_rider?.name || '—'}</td>
                    <td className="px-2.5 py-2.5"><Link aria-label={`View order ${getOrderNumber(order)}`} to={adminPath('orders')} className="text-slate-400 hover:text-orange-600"><Eye className="h-3.5 w-3.5" /></Link></td>
                  </tr>
                ))}
                {!orders.length && <tr><td colSpan="8" className={`px-3 py-8 text-center text-xs ${mutedText}`}>No recent orders.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className={`border-t px-3.5 py-2 text-[9px] ${isLight ? 'border-slate-100 text-slate-400' : 'border-white/10 text-slate-500'}`}>
            Showing {Math.min(orders.length, 6)} of {orders.length} orders
          </div>
        </Card>}

        {canManageInventory && <Card isLight={isLight} className="overflow-hidden">
          <div className={`flex items-center justify-between border-b px-3.5 py-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
            <PanelTitle icon={Package} title="Low Stock Alert" isLight={isLight} />
            <Link to={adminPath('inventory')} className="text-[9px] font-semibold text-orange-600 hover:text-orange-700">View all</Link>
          </div>
          <table className="w-full text-left">
            <thead className={isLight ? 'bg-slate-50 text-slate-500' : 'bg-white/[0.03] text-slate-400'}>
              <tr className="text-[8px] font-semibold uppercase tracking-wide">
                <th className="px-2.5 py-2">Product</th><th className="px-2.5 py-2">Stock</th><th className="px-2.5 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {lowStock.map((product) => (
                <tr key={product.id} className={`border-t text-[9px] ${isLight ? 'border-slate-100' : 'border-white/[0.06]'}`}>
                  <td className={`max-w-32 truncate px-2.5 py-2 ${panelText}`}>{product.name}</td>
                  <td className={`px-2.5 py-2 ${mutedText}`}>{product.stockQuantity}</td>
                  <td className="px-2.5 py-2"><span className={`rounded px-1.5 py-1 text-[8px] font-semibold ${Number(product.stockQuantity) <= 5 ? 'bg-red-100 text-red-600' : 'bg-orange-100 text-orange-700'}`}>{Number(product.stockQuantity) <= 5 ? 'Critical' : 'Low'}</span></td>
                </tr>
              ))}
              {!lowStock.length && <tr><td colSpan="3" className={`px-3 py-7 text-center text-[10px] ${mutedText}`}>No low-stock products found.</td></tr>}
            </tbody>
          </table>
        </Card>}
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-md border bg-gradient-to-r from-orange-50 to-white px-4 py-3 ${isLight ? 'border-orange-100' : 'border-white/10 bg-[#191a1c]'}`}>
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-100 text-orange-600"><ShoppingBag className="h-4 w-4" /></span>
          <div><p className={`text-[10px] font-bold ${panelText}`}>Jhyaap Station</p><p className={`text-[8px] ${mutedText}`}>Better Food · Faster Delivery · Happier You</p></div>
        </div>
        <div className="flex flex-wrap gap-5">
          {[
            ...(canReadCustomers ? [{ label: 'Total Customers', value: customerCount, icon: Users }] : []),
            ...(canReadProducts ? [{ label: 'Active Products', value: products.length, icon: Package }] : []),
            ...(canReadRiders ? [{ label: 'Total Riders', value: riderCount, icon: Truck }] : []),
            ...(canReadOrders ? [{ label: 'Pending Payments', value: unpaidOrders.length, icon: Banknote }] : []),
          ].map((item) => <div key={item.label} className="flex items-center gap-2"><item.icon className="h-4 w-4 text-orange-500" /><div><p className={`text-[8px] ${mutedText}`}>{item.label}</p><p className={`text-[10px] font-bold ${panelText}`}>{item.value}</p></div></div>)}
        </div>
      </div>

      <FloatingNotification
        show={showNotification}
        onClose={() => setShowNotification(false)}
        title={notificationData.title}
        message={notificationData.message}
        type={notificationData.type}
        duration={8000}
      />
    </div>
  );
}
