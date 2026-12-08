import { useState, useMemo, useEffect } from 'react';
import { Search, Mail, TrendingUp, ShoppingCart } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { getBackendCustomers } from '@/lib/backendAPI';


export default function AdminUsersPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const [customers, setCustomers] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    let active = true;
    getBackendCustomers().then((data) => {
      if (!active || !Array.isArray(data)) return;
      setCustomers(data.map((customer) => ({
        id: customer.id,
        name: customer.name || 'Customer',
        email: customer.email || '',
        phone: customer.phone_number || '',
        location: customer.address || 'Kathmandu',
        joinedDate: customer.created_at || '',
        totalOrders: Number(customer.total_orders || 0),
        totalSpent: Number(customer.total_spent || 0),
        lastOrder: customer.last_order || '',
        status: customer.is_active === false ? 'inactive' : 'active',
      })));
    }).catch((error) => { console.error('Failed to load live admin data:', error); });
    return () => { active = false; };
  }, []);
  const filtered = useMemo(() => {
    return customers.filter((c) => {
      const matchesQuery = 
        c.name.toLowerCase().includes(query.toLowerCase()) ||
        c.email.toLowerCase().includes(query.toLowerCase()) ||
        c.phone.includes(query) ||
        c.location.toLowerCase().includes(query.toLowerCase());
      const matchesStatus = !statusFilter || c.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [customers, query, statusFilter]);

  const totalSpent = customers.reduce((sum, c) => sum + c.totalSpent, 0);
  const activeCustomers = customers.filter((c) => c.status === 'active').length;
  const avgOrders = customers.length > 0 ? Math.round(customers.reduce((sum, c) => sum + c.totalOrders, 0) / customers.length) : 0;

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 animate-fade-in">
      <AdminBackButton />
      
      <header className={`panel relative flex flex-col gap-5 overflow-hidden border-[#C9A84C]/30 bg-gradient-to-r from-[#C9A84C]/15 via-[#C9A84C]/5 to-transparent p-5 shadow-xl shadow-[#C9A84C]/10 backdrop-blur-xl sm:flex-row sm:items-end sm:justify-between sm:p-7 ${
        isLight ? 'border-gray-200' : ''
      }`}>
        <div className="absolute inset-0 bg-gradient-to-r from-[#C9A84C]/10 to-transparent animate-shimmer bg-[length:200%_100%]" />
        <div className="relative">
          <h1 className={`font-display text-3xl font-bold tracking-tight bg-gradient-to-r bg-clip-text text-transparent sm:text-4xl ${
            isLight 
              ? 'text-gray-900 from-gray-900 to-gray-700' 
              : 'text-white from-white to-white/80'
          }`}>Customers & Users</h1>
          <p className={`mt-2 text-sm ${isLight ? 'text-gray-600' : 'text-[#888888]'}`}>Manage your customer base</p>
        </div>
        <div className="relative grid grid-cols-2 gap-4 sm:flex sm:items-center">
          <div className="text-right">
            <p className={`text-xs uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-[#666666]'}`}>Total Customers</p>
            <p className={`text-lg font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{customers.length}</p>
          </div>
          <div className={`hidden h-8 w-px sm:block ${isLight ? 'bg-gray-200' : 'bg-white/10'}`} />
          <div className="text-right">
            <p className={`text-xs uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-[#666666]'}`}>Total Revenue</p>
            <p className="text-lg font-bold text-[#C9A84C]">Rs {totalSpent.toLocaleString()}</p>
          </div>
        </div>
      </header>

      <section aria-label="Customer overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className={`panel p-5 backdrop-blur-xl border hover:border-[#C9A84C]/50 transition-all duration-500 hover:shadow-2xl hover:shadow-[#C9A84C]/20 hover:scale-[1.02] animate-slide-up relative overflow-hidden ${
          isLight 
            ? 'bg-white border-gray-200 hover:shadow-gray-100' 
            : 'bg-gradient-to-br from-[#1A1A1A]/80 to-[#0F0F0F]/80 border-white/10'
        }`}>
          <div className="absolute inset-0 bg-gradient-to-br from-[#C9A84C]/10 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-500" />
          <div className="relative flex items-center gap-4">
            <span className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-[#C9A84C]/20 text-[#C9A84C] group-hover:scale-110 group-hover:rotate-6 transition-all duration-500 animate-float">
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Active Customers</p>
              <p className={`mt-1 text-2xl font-bold group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-900' : 'text-white'}`}>{activeCustomers}</p>
            </div>
          </div>
        </div>
        <div className={`panel p-5 backdrop-blur-xl border hover:border-[#C9A84C]/50 transition-all duration-500 hover:shadow-2xl hover:shadow-[#C9A84C]/20 hover:scale-[1.02] animate-slide-up relative overflow-hidden ${
          isLight 
            ? 'bg-white border-gray-200 hover:shadow-gray-100' 
            : 'bg-gradient-to-br from-[#1A1A1A]/80 to-[#0F0F0F]/80 border-white/10'
        }`} style={{ animationDelay: '0.1s' }}>
          <div className="absolute inset-0 bg-gradient-to-br from-[#C9A84C]/10 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-500" />
          <div className="relative flex items-center gap-4">
            <span className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/20 text-green-400 group-hover:scale-110 group-hover:rotate-6 transition-all duration-500 animate-float">
              <ShoppingCart className="h-5 w-5" />
            </span>
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Avg Orders/Customer</p>
              <p className={`mt-1 text-2xl font-bold group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-900' : 'text-white'}`}>{avgOrders}</p>
            </div>
          </div>
        </div>
        <div className={`panel p-5 backdrop-blur-xl border hover:border-[#C9A84C]/50 transition-all duration-500 hover:shadow-2xl hover:shadow-[#C9A84C]/20 hover:scale-[1.02] animate-slide-up relative overflow-hidden ${
          isLight 
            ? 'bg-white border-gray-200 hover:shadow-gray-100' 
            : 'bg-gradient-to-br from-[#1A1A1A]/80 to-[#0F0F0F]/80 border-white/10'
        }`} style={{ animationDelay: '0.2s' }}>
          <div className="absolute inset-0 bg-gradient-to-br from-[#C9A84C]/10 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-500" />
          <div className="relative flex items-center gap-4">
            <span className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 group-hover:scale-110 group-hover:rotate-6 transition-all duration-500 animate-float">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Avg Spend/Customer</p>
              <p className={`mt-1 text-2xl font-bold group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {customers.length ? Math.round(totalSpent / customers.length).toLocaleString() : 0}</p>
            </div>
          </div>
        </div>
      </section>

      <section className={`panel grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(180px,220px)] sm:items-center sm:p-5 ${
        isLight ? 'bg-white border-gray-200' : 'bg-[#0D0D0D]/50 border-white/10'
      }`}>
        <div className="relative min-w-0">
          <Search className={`absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-[#888888]'}`} />
          <input
            className={`input-field w-full pl-12 backdrop-blur-sm focus:border-[#C9A84C]/50 focus:ring-[#C9A84C]/20 focus:shadow-lg focus:shadow-[#C9A84C]/20 transition-all duration-300 ${
              isLight 
                ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                : 'bg-[#1A1A1A]/80 border-white/10 text-white'
            }`}
            placeholder="Search name, email, phone, location..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className={`input-field w-full backdrop-blur-sm focus:border-[#C9A84C]/50 focus:ring-[#C9A84C]/20 focus:shadow-lg focus:shadow-[#C9A84C]/20 transition-all duration-300 ${
            isLight 
              ? 'bg-gray-50 border-gray-300 text-gray-900' 
              : 'bg-[#1A1A1A]/80 border-white/10 text-white'
          }`}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </section>

      <section className={`panel overflow-hidden backdrop-blur-xl border hover:border-[#C9A84C]/50 transition-all duration-500 hover:shadow-2xl hover:shadow-[#C9A84C]/20 relative overflow-hidden ${
        isLight 
          ? 'bg-white border-gray-200 hover:shadow-gray-100' 
          : 'bg-gradient-to-br from-[#1A1A1A]/80 to-[#0F0F0F]/80 border-white/10'
      }`}>
        <div className="absolute inset-0 bg-gradient-to-br from-[#C9A84C]/5 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-500" />
        <div className="relative hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className={`text-xs uppercase tracking-wider ${
              isLight 
                ? 'bg-gray-50 text-gray-500' 
                : 'bg-[#0A0A0A]/60 text-[#888888]'
            }`}>
              <tr>
                <th className="px-6 py-4 font-semibold">Customer</th>
                <th className="px-6 py-4 font-semibold">Contact</th>
                <th className="px-6 py-4 font-semibold">Location</th>
                <th className="px-6 py-4 font-semibold">Joined</th>
                <th className="px-6 py-4 font-semibold">Orders</th>
                <th className="px-6 py-4 font-semibold">Total Spent</th>
                <th className="px-6 py-4 font-semibold">Last Order</th>
                <th className="px-6 py-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${
              isLight ? 'divide-gray-200' : 'divide-white/5'
            }`}>
              {filtered.map((customer, index) => (
                <tr key={customer.id} className={`hover:shadow-lg hover:shadow-[#C9A84C]/10 transition-all duration-300 group ${
                  isLight ? 'hover:bg-gray-50' : 'hover:bg-white/[0.05]'
                }`} style={{ animationDelay: `${index * 50}ms` }}>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4">
                      <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#C9A84C] to-[#A68B3D] text-sm font-bold uppercase text-white shadow-lg shadow-[#C9A84C]/20 group-hover:scale-110 group-hover:rotate-6 group-hover:shadow-xl group-hover:shadow-[#C9A84C]/40 transition-all duration-300">
                        {customer.name.charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <p className={`truncate font-semibold group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-900' : 'text-white'}`}>{customer.name}</p>
                        <p className={`text-xs group-hover:text-[#666666] transition-colors ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{customer.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className={`px-6 py-4 group-hover:text-white transition-colors ${isLight ? 'text-gray-600 hover:text-gray-900' : 'text-[#888888]'}`}>{customer.phone}</td>
                  <td className={`px-6 py-4 group-hover:text-white transition-colors ${isLight ? 'text-gray-600 hover:text-gray-900' : 'text-[#888888]'}`}>{customer.location}</td>
                  <td className={`px-6 py-4 group-hover:text-white transition-colors ${isLight ? 'text-gray-500 hover:text-gray-900' : 'text-[#666666]'}`}>
                    {new Date(customer.joinedDate).toLocaleDateString()}
                  </td>
                  <td className={`px-6 py-4 font-semibold group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-900' : 'text-white'}`}>{customer.totalOrders}</td>
                  <td className={`px-6 py-4 font-bold group-hover:text-white transition-colors ${isLight ? 'text-gray-900 hover:text-[#C9A84C]' : 'text-[#C9A84C]'}`}>Rs {customer.totalSpent.toLocaleString()}</td>
                  <td className={`px-6 py-4 group-hover:text-white transition-colors ${isLight ? 'text-gray-500 hover:text-gray-900' : 'text-[#666666]'}`}>
                    {customer.lastOrder ? new Date(customer.lastOrder).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold border ${
                      customer.status === 'active' 
                        ? 'bg-green-500/15 text-green-400 border-green-500/20 shadow-lg shadow-green-500/10' 
                        : 'bg-red-500/15 text-red-400 border-red-500/20 shadow-lg shadow-red-500/10'
                    }`}>
                      {customer.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="relative grid gap-3 p-3 xl:hidden">
          {filtered.map((customer) => (
            <article key={customer.id} className={`rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#0A0A0A]/50'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#C9A84C] to-[#A68B3D] text-sm font-bold uppercase text-white">{customer.name.charAt(0)}</span>
                  <div className="min-w-0">
                    <p className={`truncate font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{customer.name}</p>
                    <p className={`truncate text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{customer.email}</p>
                  </div>
                </div>
                <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-bold ${
                  customer.status === 'active' ? 'border-green-500/20 bg-green-500/15 text-green-400' : 'border-red-500/20 bg-red-500/15 text-red-400'
                }`}>{customer.status}</span>
              </div>
              <dl className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 text-sm sm:grid-cols-3 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                <div><dt className="text-xs text-gray-500">Contact</dt><dd className={`mt-1 break-all ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{customer.phone || '—'}</dd></div>
                <div><dt className="text-xs text-gray-500">Location</dt><dd className={`mt-1 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{customer.location}</dd></div>
                <div><dt className="text-xs text-gray-500">Joined</dt><dd className={`mt-1 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{new Date(customer.joinedDate).toLocaleDateString()}</dd></div>
                <div><dt className="text-xs text-gray-500">Orders</dt><dd className={`mt-1 font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{customer.totalOrders}</dd></div>
                <div><dt className="text-xs text-gray-500">Total Spent</dt><dd className="mt-1 font-bold text-[#C9A84C]">Rs {customer.totalSpent.toLocaleString()}</dd></div>
                <div><dt className="text-xs text-gray-500">Last Order</dt><dd className={`mt-1 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{customer.lastOrder ? new Date(customer.lastOrder).toLocaleDateString() : '—'}</dd></div>
              </dl>
            </article>
          ))}
        </div>
        {filtered.length === 0 && (
          <p className="px-6 py-16 text-center text-[#888888]">No customers match your filters</p>
        )}
      </section>
    </div>
  );
}
