import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Search, Calendar, Percent, DollarSign, Truck, Copy, Check, X } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { createBackendCoupon, deleteBackendCoupon, getBackendCoupons, updateBackendCoupon } from '@/lib/backendAPI';

const initialFormData = {
  code: '',
  type: 'percentage',
  value: 0,
  minOrder: 0,
  maxUses: 100,
  expiresAt: '',
};

function localDateTime(date, endOfDay = false) {
  const pad = (value) => String(value).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  return `${year}-${month}-${day}T${endOfDay ? '23:59:59' : '00:00:00'}`;
}

function normalizeCoupon(coupon) {
  const validFrom = Date.parse(coupon.valid_from);
  const expiresAt = Date.parse(coupon.valid_until);
  const now = Date.now();
  const status = Number.isFinite(expiresAt) && expiresAt < now
    ? 'expired'
    : !coupon.is_active
      ? 'disabled'
      : Number.isFinite(validFrom) && validFrom > now
        ? 'scheduled'
        : 'active';

  return {
    id: coupon.id,
    code: coupon.code,
    type: coupon.coupon_type === 'fixed_amount' ? 'flat' : coupon.coupon_type,
    value: Number(coupon.value || 0),
    minOrder: Number(coupon.minimum_order_amount || 0),
    maxUses: coupon.usage_limit == null ? 0 : Number(coupon.usage_limit),
    usesCount: Number(coupon.usage_count || 0),
    expiresAt: coupon.valid_until || '',
    status,
    createdAt: coupon.created_at || '',
  };
}

export default function AdminCouponsPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const [coupons, setCoupons] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingCouponId, setDeletingCouponId] = useState(null);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  useEffect(() => {
    let active = true;
    getBackendCoupons().then((data) => {
      if (!active) return;
      if (!Array.isArray(data)) throw new Error('The backend returned an invalid coupon list.');
      setCoupons(data.map(normalizeCoupon));
    }).catch((error) => {
      if (!active) return;
      console.error('Failed to load coupons:', error);
      setPageError(error.message || 'Unable to load coupons.');
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => { active = false; };
  }, []);

  const [formData, setFormData] = useState(initialFormData);

  const filteredCoupons = coupons.filter((coupon) => {
    const matchesSearch = searchQuery === '' || coupon.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || coupon.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const activeCoupons = coupons.filter((c) => c.status === 'active').length;
  const expiredCoupons = coupons.filter((c) => c.status === 'expired').length;
  const expiringSoonCoupons = coupons.filter((coupon) => {
    const expiresAt = Date.parse(coupon.expiresAt);
    const now = Date.now();
    return coupon.status === 'active' && Number.isFinite(expiresAt) && expiresAt >= now && expiresAt <= now + 7 * 24 * 60 * 60 * 1000;
  }).length;

  const handleDelete = async (id, code) => {
    if (!window.confirm(`Delete coupon "${code}"? This cannot be undone.`)) return;
    setPageError('');
    setDeletingCouponId(id);
    try {
      await deleteBackendCoupon(id);
      setCoupons((current) => current.filter((coupon) => coupon.id !== id));
    } catch (error) {
      console.error('Failed to delete coupon:', error);
      setPageError(error.message || 'Unable to delete coupon.');
    } finally {
      setDeletingCouponId(null);
    }
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch (error) {
      console.error('Failed to copy coupon code:', error);
      setPageError('Unable to copy the coupon code. Check clipboard permissions and try again.');
    }
  };

  const handleSave = async () => {
    const code = formData.code.trim().toUpperCase();
    const value = Number(formData.value);
    const minOrder = Number(formData.minOrder);
    const maxUses = Number(formData.maxUses);
    if (!/^[A-Z0-9]{3,20}$/.test(code)) {
      setFormError('Coupon code must contain 3-20 letters or numbers.');
      return;
    }
    if (formData.type !== 'free_delivery' && (!Number.isFinite(value) || value <= 0 || (formData.type === 'percentage' && value > 100))) {
      setFormError(formData.type === 'percentage' ? 'Percentage must be greater than 0 and no more than 100.' : 'Discount amount must be greater than 0.');
      return;
    }
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      setFormError('Minimum order must be zero or greater.');
      return;
    }
    if (formData.maxUses !== 0 && (!Number.isInteger(maxUses) || maxUses < 1)) {
      setFormError('Maximum uses must be a positive whole number, or 0 for unlimited.');
      return;
    }
    const expiration = Date.parse(`${formData.expiresAt}T23:59:59`);
    if (!formData.expiresAt || !Number.isFinite(expiration) || expiration < Date.now()) {
      setFormError('Choose an expiration date that is today or later.');
      return;
    }

    setFormError('');
    setPageError('');
    setIsSaving(true);
    const payload = {
      coupon_type: formData.type === 'flat' ? 'fixed_amount' : formData.type,
      value: formData.type === 'free_delivery' ? 0 : value,
      minimum_order_amount: minOrder,
      usage_limit: maxUses === 0 ? null : maxUses,
      valid_until: `${formData.expiresAt}T23:59:59`,
    };

    try {
      const savedCoupon = editingCoupon
        ? await updateBackendCoupon(editingCoupon.id, payload)
        : await createBackendCoupon({
            ...payload,
            code,
            description: null,
            usage_count: 0,
            valid_from: localDateTime(new Date()),
            is_active: true,
          });
      const normalizedCoupon = normalizeCoupon(savedCoupon);
      setCoupons((current) => editingCoupon
        ? current.map((coupon) => coupon.id === editingCoupon.id ? normalizedCoupon : coupon)
        : [normalizedCoupon, ...current]);
      setShowModal(false);
      setEditingCoupon(null);
      setFormData(initialFormData);
    } catch (error) {
      console.error('Failed to save coupon:', error);
      setFormError(error.message || 'Unable to save coupon.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (coupon) => {
    setFormError('');
    setEditingCoupon(coupon);
    setFormData({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minOrder: coupon.minOrder,
      maxUses: coupon.maxUses,
      expiresAt: coupon.expiresAt.slice(0, 10),
    });
    setShowModal(true);
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'percentage': return Percent;
      case 'flat': return DollarSign;
      case 'free_delivery': return Truck;
      default: return Percent;
    }
  };

  const getTypeLabel = (type) => {
    switch (type) {
      case 'percentage': return 'Percentage';
      case 'flat': return 'Flat Amount';
      case 'free_delivery': return 'Free Delivery';
      default: return type;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'expired': return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'disabled': return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
      case 'scheduled': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      default: return 'bg-gray-500/20 text-gray-400';
    }
  };

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 animate-fade-in">
      <AdminBackButton />
      {pageError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{pageError}</p>}
      {isLoading && <p className="text-sm text-gray-400">Loading coupons...</p>}

      <header className={`panel flex flex-col gap-5 border-[#C9A84C]/30 bg-gradient-to-r from-[#C9A84C]/15 via-[#C9A84C]/5 to-transparent p-5 shadow-xl shadow-[#C9A84C]/10 sm:flex-row sm:items-end sm:justify-between sm:p-7 ${
        isLight ? 'border-gray-200' : ''
      }`}>
        <div>
          <h1 className={`font-display text-3xl font-bold tracking-tight sm:text-4xl ${
            isLight ? 'text-gray-900' : 'text-white'
          }`}>Coupons & Discounts</h1>
          <p className={`mt-2 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Manage promotional codes and discounts</p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:flex sm:items-center">
          <div className="text-right">
            <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Active</p>
            <p className="text-lg font-bold text-green-400">{activeCoupons}</p>
          </div>
          <div className={`hidden h-8 w-px sm:block ${isLight ? 'bg-gray-200' : 'bg-white/10'}`} />
          <div className="text-right">
            <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Expired</p>
            <p className="text-lg font-bold text-red-400">{expiredCoupons}</p>
          </div>
        </div>
      </header>

      <section aria-label="Coupon overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className={`panel p-5 border hover:border-white/20 transition-all duration-300 hover:shadow-xl hover:scale-105 animate-slide-up ${
          isLight 
            ? 'bg-white border-gray-200 hover:border-gray-300 hover:shadow-gray-200' 
            : 'bg-gradient-to-br from-[#0D0D0D]/80 to-[#0A0A0A]/40 border-white/10 hover:shadow-black/20'
        }`}>
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#C9A84C]/20 text-[#C9A84C]">
              <Percent className="h-5 w-5" />
            </span>
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>Total Coupons</p>
              <p className={`mt-1 text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{coupons.length}</p>
            </div>
          </div>
        </div>
        <div className={`panel p-5 border hover:border-white/20 transition-all duration-300 hover:shadow-xl hover:scale-105 animate-slide-up ${
          isLight 
            ? 'bg-white border-gray-200 hover:border-gray-300 hover:shadow-gray-200' 
            : 'bg-gradient-to-br from-[#0D0D0D]/80 to-[#0A0A0A]/40 border-white/10 hover:shadow-black/20'
        }`} style={{ animationDelay: '0.1s' }}>
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/20 text-green-400">
              <Check className="h-5 w-5" />
            </span>
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>Total Uses</p>
              <p className={`mt-1 text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{coupons.reduce((sum, c) => sum + c.usesCount, 0)}</p>
            </div>
          </div>
        </div>
        <div className={`panel p-5 border hover:border-white/20 transition-all duration-300 hover:shadow-xl hover:scale-105 animate-slide-up ${
          isLight 
            ? 'bg-white border-gray-200 hover:border-gray-300 hover:shadow-gray-200' 
            : 'bg-gradient-to-br from-[#0D0D0D]/80 to-[#0A0A0A]/40 border-white/10 hover:shadow-black/20'
        }`} style={{ animationDelay: '0.2s' }}>
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400">
              <Calendar className="h-5 w-5" />
            </span>
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>Expiring Soon</p>
              <p className={`mt-1 text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{expiringSoonCoupons}</p>
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingCoupon(null);
            setFormData(initialFormData);
            setFormError('');
            setShowModal(true);
          }}
          className={`panel p-5 border hover:border-[#C9A84C]/50 transition-all duration-300 hover:shadow-xl hover:scale-105 animate-slide-up flex items-center justify-center gap-3 cursor-pointer ${
            isLight 
              ? 'bg-white border-gray-200 hover:border-[#C9A84C]/50 hover:shadow-[#C9A84C]/20' 
              : 'bg-gradient-to-br from-[#C9A84C]/20 to-[#C9A84C]/5 border-[#C9A84C]/30 hover:shadow-[#C9A84C]/20'
          }`}
          style={{ animationDelay: '0.3s' }}
        >
          <Plus className="h-5 w-5 text-[#C9A84C]" />
          <span className="font-bold text-[#C9A84C]">Create Coupon</span>
        </button>
      </section>

      <section className={`panel overflow-hidden ${
        isLight ? 'bg-white border-gray-200' : 'bg-[#0A0A0A]/50 border-white/10'
      }`}>
        <div className="flex flex-col gap-4 border-b border-gray-500/15 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="relative min-w-0 flex-1">
            <Search className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 ${isLight ? 'text-gray-400' : 'text-gray-400'}`} />
            <input
              type="text"
              placeholder="Search coupons..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`input-field w-full pl-12 focus:border-[#C9A84C]/50 ${
                isLight 
                  ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                  : 'bg-[#0A0A0A]/50 border-white/10 text-white'
              }`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`input-field w-full sm:w-52 focus:border-[#C9A84C]/50 ${
              isLight 
                ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                : 'bg-[#0A0A0A]/50 border-white/10 text-white'
            }`}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="disabled">Disabled</option>
            <option value="scheduled">Scheduled</option>
          </select>
        </div>

        <div className="hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className={`text-xs uppercase tracking-wider ${
              isLight 
                ? 'bg-gray-50 text-gray-600' 
                : 'bg-[#0A0A0A]/60 text-gray-500'
            }`}>
              <tr>
                <th className="px-6 py-4 font-semibold">Coupon Code</th>
                <th className="px-6 py-4 font-semibold">Type</th>
                <th className="px-6 py-4 font-semibold">Value</th>
                <th className="px-6 py-4 font-semibold">Min Order</th>
                <th className="px-6 py-4 font-semibold">Usage</th>
                <th className="px-6 py-4 font-semibold">Expires</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${
              isLight ? 'divide-gray-200' : 'divide-white/5'
            }`}>
              {filteredCoupons.map((coupon) => {
                const TypeIcon = getTypeIcon(coupon.type);
                const usagePercent = coupon.maxUses ? Math.min(100, (coupon.usesCount / coupon.maxUses) * 100) : 0;
                return (
                  <tr key={coupon.id} className={`transition-colors group ${
                    isLight ? 'hover:bg-gray-50' : 'hover:bg-white/[0.03]'
                  }`}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-10 w-10 items-center justify-center rounded-xl border font-mono font-bold text-[#C9A84C] ${
                          isLight 
                            ? 'bg-gray-100 border-gray-200' 
                            : 'bg-[#0A0A0A] border-white/10'
                        }`}>
                          {coupon.code.slice(0, 2)}
                        </div>
                        <div>
                          <p className={`font-semibold group-hover:text-[#C9A84C] transition-colors ${isLight ? 'text-gray-900' : 'text-white'}`}>{coupon.code}</p>
                          <button
                            onClick={() => handleCopyCode(coupon.code)}
                            className="text-xs text-gray-500 hover:text-[#C9A84C] transition-colors flex items-center gap-1"
                          >
                            {copiedCode === coupon.code ? (
                              <>
                                <Check className="h-3 w-3" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <TypeIcon className="h-4 w-4 text-gray-400" />
                        <span className={`text-gray-300 ${isLight ? 'text-gray-600' : ''}`}>{getTypeLabel(coupon.type)}</span>
                      </div>
                    </td>
                    <td className={`px-6 py-4 font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                      {coupon.type === 'percentage' ? `${coupon.value}%` : coupon.type === 'flat' ? `Rs ${coupon.value}` : 'Free'}
                    </td>
                    <td className={`px-6 py-4 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Rs {coupon.minOrder.toLocaleString()}</td>
                    <td className="px-6 py-4">
                      <div className="w-32">
                        <div className="mb-1 flex justify-between text-xs">
                          <span className={`text-gray-400 ${isLight ? 'text-gray-500' : ''}`}>{coupon.usesCount}/{coupon.maxUses || 'Unlimited'}</span>
                          <span className={`text-gray-500 ${isLight ? 'text-gray-400' : ''}`}>{Math.round(usagePercent)}%</span>
                        </div>
                        <div className={`h-2 overflow-hidden rounded-full ${isLight ? 'bg-gray-200' : 'bg-[#0A0A0A]'}`}>
                          <div
                            className={`h-full rounded-full transition-all ${
                              usagePercent >= 90 ? 'bg-red-500' : usagePercent >= 70 ? 'bg-[#C9A84C]' : 'bg-green-500'
                            }`}
                            style={{ width: `${usagePercent}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className={`px-6 py-4 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>{new Date(coupon.expiresAt).toLocaleDateString()}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold border ${getStatusColor(coupon.status)}`}>
                        {coupon.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleEdit(coupon)}
                          className={`rounded-xl p-2.5 transition-all hover:scale-110 ${
                            isLight 
                              ? 'text-gray-400 hover:bg-gray-100 hover:text-[#C9A84C]' 
                              : 'text-gray-400 hover:bg-white/5 hover:text-[#C9A84C]'
                          }`}
                          aria-label="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(coupon.id, coupon.code)}
                          disabled={deletingCouponId === coupon.id}
                          className="rounded-xl p-2.5 text-gray-400 hover:bg-red-500/10 hover:text-red-400 transition-all hover:scale-110"
                          aria-label="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 p-3 xl:hidden">
          {filteredCoupons.map((coupon) => {
            const TypeIcon = getTypeIcon(coupon.type);
            const usagePercent = coupon.maxUses ? Math.min(100, (coupon.usesCount / coupon.maxUses) * 100) : 0;
            return (
              <article key={coupon.id} className={`rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#0A0A0A]/50'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border font-mono font-bold text-[#C9A84C] ${isLight ? 'border-gray-200 bg-gray-100' : 'border-white/10 bg-[#0A0A0A]'}`}>{coupon.code.slice(0, 2)}</span>
                    <div className="min-w-0">
                      <p className={`truncate font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{coupon.code}</p>
                      <button onClick={() => handleCopyCode(coupon.code)} className="mt-1 flex items-center gap-1 text-xs text-gray-500 hover:text-[#C9A84C]">
                        {copiedCode === coupon.code ? <><Check className="h-3 w-3" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
                      </button>
                    </div>
                  </div>
                  <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-bold ${getStatusColor(coupon.status)}`}>{coupon.status}</span>
                </div>
                <div className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 text-sm sm:grid-cols-3 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                  <div><p className="text-xs text-gray-500">Type</p><p className={`mt-1 flex items-center gap-1.5 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}><TypeIcon className="h-3.5 w-3.5" />{getTypeLabel(coupon.type)}</p></div>
                  <div><p className="text-xs text-gray-500">Value</p><p className={`mt-1 font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{coupon.type === 'percentage' ? `${coupon.value}%` : coupon.type === 'flat' ? `Rs ${coupon.value}` : 'Free'}</p></div>
                  <div><p className="text-xs text-gray-500">Min Order</p><p className={`mt-1 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>Rs {coupon.minOrder.toLocaleString()}</p></div>
                  <div className="col-span-2 sm:col-span-1">
                    <div className="mb-1 flex justify-between text-xs"><span className="text-gray-500">{coupon.usesCount}/{coupon.maxUses || 'Unlimited'}</span><span className="text-gray-500">{Math.round(usagePercent)}%</span></div>
                    <div className={`h-2 overflow-hidden rounded-full ${isLight ? 'bg-gray-200' : 'bg-[#0A0A0A]'}`}><div className={`h-full rounded-full ${usagePercent >= 90 ? 'bg-red-500' : usagePercent >= 70 ? 'bg-[#C9A84C]' : 'bg-green-500'}`} style={{ width: `${usagePercent}%` }} /></div>
                  </div>
                  <div><p className="text-xs text-gray-500">Expires</p><p className={`mt-1 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{new Date(coupon.expiresAt).toLocaleDateString()}</p></div>
                </div>
                <div className={`mt-3 flex justify-end gap-2 border-t pt-3 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                  <button onClick={() => handleEdit(coupon)} className={`rounded-lg p-2.5 ${isLight ? 'text-gray-500 hover:bg-gray-100 hover:text-[#C9A84C]' : 'text-gray-400 hover:bg-white/5 hover:text-[#C9A84C]'}`} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => handleDelete(coupon.id, coupon.code)} disabled={deletingCouponId === coupon.id} className="rounded-lg p-2.5 text-gray-400 hover:bg-red-500/10 hover:text-red-400" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-6">
          <div className={`absolute inset-0 backdrop-blur-sm ${isLight ? 'bg-gray-900/50' : 'bg-[#0A0A0A]/80'}`} onClick={() => setShowModal(false)} />
          <div className={`relative my-auto max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-5 shadow-2xl backdrop-blur-xl animate-fade-in sm:p-7 ${
            isLight 
              ? 'bg-white border-gray-200' 
              : 'bg-[#0D0D0D]/95 border-white/10'
          }`}>
            <div className="mb-6 flex items-center justify-between">
              <h2 className={`text-xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                {editingCoupon ? 'Edit Coupon' : 'Create New Coupon'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className={`rounded-lg p-2 transition-colors ${
                  isLight 
                    ? 'text-gray-400 hover:bg-gray-100 hover:text-gray-900' 
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
                  Coupon Code
                </label>
                <input
                  type="text"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  disabled={Boolean(editingCoupon)}
                  required
                  maxLength={20}
                  pattern="[A-Z0-9]{3,20}"
                  placeholder="e.g., WELCOME15"
                  className={`input-field w-full font-mono focus:border-[#C9A84C]/50 ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                />
              </div>

              <div>
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
                  Discount Type
                </label>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  className={`input-field w-full focus:border-[#C9A84C]/50 ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                >
                  <option value="percentage">Percentage Off</option>
                  <option value="flat">Flat Amount</option>
                  <option value="free_delivery">Free Delivery</option>
                </select>
              </div>

              {formData.type !== 'free_delivery' && (
                <div>
                  <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
                    {formData.type === 'percentage' ? 'Percentage (%)' : 'Amount (Rs)'}
                  </label>
                  <input
                    type="number"
                    value={formData.value}
                    onChange={(e) => setFormData({ ...formData, value: e.target.value === '' ? '' : Number(e.target.value) })}
                    min="0"
                    max={formData.type === 'percentage' ? '100' : undefined}
                    step="any"
                    required
                    placeholder={formData.type === 'percentage' ? '15' : '500'}
                    className={`input-field w-full focus:border-[#C9A84C]/50 ${
                      isLight 
                        ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                        : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                    }`}
                  />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
                    Minimum Order (Rs)
                  </label>
                  <input
                    type="number"
                    value={formData.minOrder}
                    onChange={(e) => setFormData({ ...formData, minOrder: e.target.value === '' ? '' : Number(e.target.value) })}
                    min="0"
                    step="any"
                    required
                    placeholder="1000"
                    className={`input-field w-full focus:border-[#C9A84C]/50 ${
                      isLight 
                        ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                        : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                    }`}
                  />
                </div>
                <div>
                  <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
                    Max Uses (0 = unlimited)
                  </label>
                  <input
                    type="number"
                    value={formData.maxUses}
                    onChange={(e) => setFormData({ ...formData, maxUses: e.target.value === '' ? '' : Number(e.target.value) })}
                    min="0"
                    step="1"
                    required
                    placeholder="100"
                    className={`input-field w-full focus:border-[#C9A84C]/50 ${
                      isLight 
                        ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                        : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
                  Expiration Date
                </label>
                <input
                  type="date"
                  value={formData.expiresAt}
                  onChange={(e) => setFormData({ ...formData, expiresAt: e.target.value })}
                  min={localDateTime(new Date()).slice(0, 10)}
                  required
                  className={`input-field w-full focus:border-[#C9A84C]/50 ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                />
              </div>
            </div>

            {formError && <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{formError}</p>}

            <div className="mt-6 flex gap-3">
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 btn-primary"
              >
                {isSaving ? 'Saving...' : editingCoupon ? 'Update Coupon' : 'Create Coupon'}
              </button>
              <button
                onClick={() => setShowModal(false)}
                disabled={isSaving}
                className={`flex-1 rounded-xl border px-4 py-3 text-sm font-medium transition-all hover:bg-white/5 ${
                  isLight 
                    ? 'border-gray-300 text-gray-900 hover:bg-gray-100' 
                    : 'border-white/10 text-white'
                }`}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
