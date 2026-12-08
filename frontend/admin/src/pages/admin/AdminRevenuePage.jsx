import { useEffect, useState } from 'react';
import { TrendingUp, DollarSign, ShoppingCart, Users, Calendar, Download, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { getAdminRiderCodReport, getBackendCustomers, getBackendDailySales, getBackendPopularProducts, getBackendSalesSummary } from '@/lib/backendAPI';
import AdminWorkflowLinks from '@/components/admin/AdminWorkflowLinks';

function escapeCsvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export default function AdminRevenuePage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const [period, setPeriod] = useState('7d');
  const [summary, setSummary] = useState({ total_revenue: 0, total_orders: 0, average_order_value: 0 });
  const [revenueData, setRevenueData] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [onlineOrderSummary, setOnlineOrderSummary] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const days = Number(period.replace('d', ''));
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    Promise.all([getBackendSalesSummary(days), getBackendDailySales(days), getBackendPopularProducts(5), getBackendCustomers(), getAdminRiderCodReport(days)])
      .then(([nextSummary, daily, products, customers, orderPayments]) => {
        if (!active) return;
        setSummary({ ...(nextSummary || {}), total_customers: (customers || []).length });
        setRevenueData((daily || []).map((item) => ({
          date: String(item.date),
          revenue: Number(item.revenue || 0),
          orders: Number(item.orders || 0),
          customers: Number(item.customers || item.orders || 0),
        })).reverse());
        setTopProducts((products || []).map((item) => ({
          id: item.id,
          name: item.name,
          brand: item.category || 'Product',
          sales: Number(item.sales || item.reviews || 0),
          revenue: Number(item.revenue || 0),
        })));
        setOnlineOrderSummary(orderPayments || {});
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Unable to load revenue data.');
          setSummary({});
          setRevenueData([]);
          setTopProducts([]);
          setOnlineOrderSummary({});
        }
      })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [days]);

  const totalRevenue = Number(summary.total_revenue || 0);
  const totalOrders = Number(summary.total_orders || 0);
  const totalCustomers = Number(summary.total_customers || 0);
  const avgOrderValue = Number(summary.average_order_value || (totalOrders ? totalRevenue / totalOrders : 0));
  const revenueGrowth = 0;
  const maxRevenue = Math.max(0, ...revenueData.map((data) => data.revenue));

  const handleExport = () => {
    const rows = [
      ['Revenue Analytics', 'Jhyaap Station'],
      ['Period', period],
      [],
      ['Summary', 'Metric', 'Value'],
      ['Summary', 'Total Revenue', totalRevenue],
      ['Summary', 'Total Orders', totalOrders],
      ['Summary', 'Total Customers', totalCustomers],
      ['Summary', 'Average Order Value', avgOrderValue],
      [],
      ['Daily Breakdown', 'Date', 'Revenue', 'Orders', 'Customers', 'Average Order Value'],
      ...revenueData.map((data) => [
        'Daily Breakdown',
        data.date,
        data.revenue,
        data.orders,
        data.customers,
        data.orders ? data.revenue / data.orders : 0,
      ]),
      [],
      ['Top Products', 'Product', 'Brand', 'Sales', 'Revenue'],
      ...topProducts.map((product) => ['Top Products', product.name, product.brand, product.sales, product.revenue]),
      [],
      ['Order & Rider Reconciliation', 'Metric', 'Value'],
      ['Order & Rider Reconciliation', 'Website order bills', onlineOrderSummary.total_payable],
      ['Order & Rider Reconciliation', 'Customer payments received', onlineOrderSummary.total_received],
      ['Order & Rider Reconciliation', 'Received in cash', onlineOrderSummary.cash_received],
      ['Order & Rider Reconciliation', 'Received by QR / online', onlineOrderSummary.qr_received],
      ['Order & Rider Reconciliation', 'Customer balance still due', onlineOrderSummary.customer_due],
      ['Order & Rider Reconciliation', 'Collected by riders', onlineOrderSummary.rider_collected],
      ['Order & Rider Reconciliation', 'Cash remitted', onlineOrderSummary.cash_remitted],
      ['Order & Rider Reconciliation', 'QR remitted', onlineOrderSummary.qr_remitted],
      ['Order & Rider Reconciliation', 'Cash remittance pending', onlineOrderSummary.cash_remittance_pending],
      ['Order & Rider Reconciliation', 'QR remittance pending', onlineOrderSummary.qr_remittance_pending],
      ['Order & Rider Reconciliation', 'Rider remittance still due', onlineOrderSummary.rider_due],
      [],
      ['Rider Balances', 'Rider', 'Cash Collected', 'QR Collected', 'Cash Remitted', 'QR Remitted', 'Handover Pending', 'Approved Deductions', 'Balance Due'],
      ...(onlineOrderSummary.rider_balances || []).map((rider) => [
        'Rider Balances',
        rider.rider_name,
        rider.cash_collected,
        rider.qr_collected,
        rider.cash_remitted,
        rider.qr_remitted,
        Number(rider.cash_remittance_pending || 0) + Number(rider.qr_remittance_pending || 0),
        rider.approved_deductions,
        rider.balance_due,
      ]),
    ];
    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    const url = window.URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `revenue-report-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 animate-fade-in">
      <AdminBackButton />
      {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
      {isLoading && <div className="text-sm text-gray-400">Loading live revenue data...</div>}
      <div className={`panel flex flex-col gap-5 border-[#C9A84C]/30 bg-gradient-to-r from-[#C9A84C]/15 via-[#C9A84C]/5 to-transparent p-5 shadow-xl shadow-[#C9A84C]/10 sm:p-6 lg:flex-row lg:items-center lg:justify-between ${
        isLight ? 'border-gray-200' : ''
      }`}>
        <div>
          <h1 className={`font-display text-3xl font-bold tracking-tight ${isLight ? 'text-gray-900' : 'text-white'}`}>Revenue Analytics</h1>
          <p className={`mt-2 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Track sales performance and revenue trends</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className={`rounded-lg border px-4 py-2.5 text-sm outline-none focus:border-[#C9A84C]/50 ${
              isLight 
                ? 'border-gray-300 bg-gray-50 text-gray-900' 
                : 'border-white/10 bg-[#0A0A0A]/50 text-white'
            }`}
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          <button type="button" onClick={handleExport} disabled={isLoading} className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors border-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
            isLight 
              ? 'border-gray-200 bg-gray-50 text-gray-900 hover:bg-gray-100' 
              : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
          }`}>
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>

      <AdminWorkflowLinks items={[
        { label: 'Reconcile rider COD', path: 'settlements', anyPermission: ['reports:read', 'finance:write'] },
        { label: 'Review website orders', path: 'orders', permission: 'orders:read' },
      ]} />
      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className={`panel rounded-2xl border p-5 sm:p-6 ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'bg-[#0D0D0D]/50 border-white/10'
        }`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#C9A84C]/20 text-[#C9A84C]">
              <DollarSign className="h-6 w-6" />
            </div>
            <div className={`flex items-center gap-1 text-sm ${revenueGrowth >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {revenueGrowth >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
              {Math.abs(revenueGrowth).toFixed(1)}%
            </div>
          </div>
          <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Total Revenue</p>
          <p className={`text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {totalRevenue.toLocaleString()}</p>
        </div>
        <div className={`panel rounded-2xl border p-5 sm:p-6 ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'bg-[#0D0D0D]/50 border-white/10'
        }`}>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400 mb-4">
            <ShoppingCart className="h-6 w-6" />
          </div>
          <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Total Orders</p>
          <p className={`text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{totalOrders}</p>
        </div>
        <div className={`panel rounded-2xl border p-5 sm:p-6 ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'bg-[#0D0D0D]/50 border-white/10'
        }`}>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 mb-4">
            <Users className="h-6 w-6" />
          </div>
          <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Total Customers</p>
          <p className={`text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{totalCustomers}</p>
        </div>
        <div className={`panel rounded-2xl border p-5 sm:p-6 ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'bg-[#0D0D0D]/50 border-white/10'
        }`}>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/20 text-green-400 mb-4">
            <TrendingUp className="h-6 w-6" />
          </div>
          <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Avg Order Value</p>
          <p className={`text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {avgOrderValue.toLocaleString()}</p>
        </div>
      </div>

      <section className={`panel rounded-2xl border p-5 sm:p-6 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#0D0D0D]/50'}`}>
        <div className="mb-4">
          <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Website orders & rider COD reconciliation</h2>
          <p className={`mt-1 text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Order bills and customer receipts use the selected period. Rider balances are all-time operations totals; pending handovers remain outstanding until Admin confirms receipt. This is not a formal double-entry trial balance.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Website order bills', onlineOrderSummary.total_payable],
            ['Customer payments received', onlineOrderSummary.total_received],
            ['Received in cash', onlineOrderSummary.cash_received],
            ['Received by QR / online', onlineOrderSummary.qr_received],
            ['Customer balance still due', onlineOrderSummary.customer_due],
            ['Collected by riders', onlineOrderSummary.rider_collected],
            ['Remitted by riders (paid)', Number(onlineOrderSummary.cash_remitted || 0) + Number(onlineOrderSummary.qr_remitted || 0)],
            ['Rider handover awaiting confirmation', Number(onlineOrderSummary.cash_remittance_pending || 0) + Number(onlineOrderSummary.qr_remittance_pending || 0)],
            ['Rider remittance still due', onlineOrderSummary.rider_due],
          ].map(([label, amount]) => (
            <div key={label} className={`rounded-xl border p-4 ${isLight ? 'border-gray-100 bg-gray-50' : 'border-white/[0.06] bg-white/[0.03]'}`}>
              <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{label}</p>
              <p className={`mt-2 text-lg font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
            </div>
          ))}
        </div>
        {(onlineOrderSummary.rider_balances || []).length > 0 && (
          <div className={`mt-5 overflow-x-auto rounded-xl border ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
            <table className="w-full min-w-[1120px] text-left text-sm">
              <thead className={isLight ? 'bg-gray-50 text-gray-500' : 'bg-white/5 text-gray-400'}>
                <tr>
                  {['Rider', 'Cash collected', 'Rider QR collected', 'Cash remitted', 'QR remitted', 'Handover pending', 'Approved deductions', 'Balance due'].map((label) => <th key={label} className="px-4 py-3 text-xs font-semibold">{label}</th>)}
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-white/[0.06]'}`}>
                {onlineOrderSummary.rider_balances.map((rider) => (
                  <tr key={rider.rider_id}>
                    <td className={`px-4 py-3 font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{rider.rider_name}</td>
                    <td className={`px-4 py-3 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{`Rs ${Number(rider.cash_collected || 0).toLocaleString()}`}</td>
                    <td className={`px-4 py-3 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{`Rs ${Number(rider.qr_collected || 0).toLocaleString()}`}</td>
                    <td className={`px-4 py-3 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{`Rs ${Number(rider.cash_remitted || 0).toLocaleString()}`}</td>
                    <td className={`px-4 py-3 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{`Rs ${Number(rider.qr_remitted || 0).toLocaleString()}`}</td>
                    <td className={`px-4 py-3 ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>{`Rs ${(Number(rider.cash_remittance_pending || 0) + Number(rider.qr_remittance_pending || 0)).toLocaleString()}`}</td>
                    <td className={`px-4 py-3 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{`Rs ${Number(rider.approved_deductions || 0).toLocaleString()}`}</td>
                    <td className={`px-4 py-3 font-semibold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>{`Rs ${Number(rider.balance_due || 0).toLocaleString()}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Revenue Chart */}
      <div className={`panel rounded-2xl border p-5 sm:p-6 ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#0D0D0D]/50 border-white/10'
      }`}>
        <h2 className={`text-lg font-semibold mb-6 ${isLight ? 'text-gray-900' : 'text-white'}`}>Revenue Trend</h2>
        <div className="overflow-x-auto pb-2">
        <div className="flex h-64 min-w-[680px] items-end gap-4 px-1">
          {revenueData.map((data) => {
            const height = maxRevenue ? (data.revenue / maxRevenue) * 100 : 0;
            return (
              <div key={data.date} className="flex-1 flex flex-col items-center gap-2">
                <div className="w-full rounded-t-lg bg-gradient-to-t from-[#C9A84C]/50 to-[#C9A84C] transition-all hover:from-[#C9A84C]/70 hover:to-[#C9A84C] cursor-pointer" style={{ height: `${height}%` }}>
                  <div className={`opacity-0 hover:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 rounded text-xs whitespace-nowrap ${
                    isLight ? 'bg-gray-800 text-white' : 'bg-[#0A0A0A] text-white'
                  }`}>
                    Rs {data.revenue.toLocaleString()}
                  </div>
                </div>
                <div className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{new Date(data.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
              </div>
            );
          })}
        </div>
        </div>
      </div>

      {/* Top Products */}
      <div className="grid gap-6 2xl:grid-cols-2">
      <div className={`panel rounded-2xl border overflow-hidden ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#0D0D0D]/50 border-white/10'
      }`}>
        <div className={`p-6 border-b ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
          <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Top Selling Products</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className={`border-b ${
              isLight 
                ? 'border-gray-200 bg-gray-50' 
                : 'border-white/10 bg-[#0A0A0A]/50'
            }`}>
              <tr>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Product</th>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Brand</th>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Sales</th>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Revenue</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${
              isLight ? 'divide-gray-200' : 'divide-white/5'
            }`}>
              {topProducts.map((product, index) => (
                <tr key={product.id} className={`transition-colors ${
                  isLight ? 'hover:bg-gray-50' : 'hover:bg-white/5'
                }`}>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#C9A84C]/20 text-[#C9A84C] text-sm font-bold">
                        {index + 1}
                      </div>
                      <span className={`font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{product.name}</span>
                    </div>
                  </td>
                  <td className={`px-6 py-4 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>{product.brand}</td>
                  <td className={`px-6 py-4 text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{product.sales}</td>
                  <td className={`px-6 py-4 text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {product.revenue.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Breakdown */}
      <div className={`panel rounded-2xl border overflow-hidden ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#0D0D0D]/50 border-white/10'
      }`}>
        <div className={`p-6 border-b ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
          <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Daily Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px]">
            <thead className={`border-b ${
              isLight 
                ? 'border-gray-200 bg-gray-50' 
                : 'border-white/10 bg-[#0A0A0A]/50'
            }`}>
              <tr>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Date</th>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Revenue</th>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Orders</th>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Customers</th>
                <th className={`px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Avg Order</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${
              isLight ? 'divide-gray-200' : 'divide-white/5'
            }`}>
              {revenueData.map((data) => (
                <tr key={data.date} className={`transition-colors ${
                  isLight ? 'hover:bg-gray-50' : 'hover:bg-white/5'
                }`}>
                  <td className={`px-6 py-4 text-sm flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-white'}`}>
                    <Calendar className={`h-4 w-4 ${isLight ? 'text-gray-400' : 'text-gray-400'}`} />
                    {new Date(data.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                  </td>
                  <td className={`px-6 py-4 text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {data.revenue.toLocaleString()}</td>
                  <td className={`px-6 py-4 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>{data.orders}</td>
                  <td className={`px-6 py-4 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>{data.customers}</td>
                  <td className={`px-6 py-4 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Rs {(data.orders ? data.revenue / data.orders : 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    </div>
  );
}
