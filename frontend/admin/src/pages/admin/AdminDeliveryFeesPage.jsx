import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Save, Search, Truck, X } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { getDeliveryFees, updateDeliveryFee } from '@/lib/backendAPI';
import { useThemeStore } from '@/store/themeStore';

const emptyForm = { delivery_fee: '', eta_minutes: '' };

export default function AdminDeliveryFeesPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const [fees, setFees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingFee, setEditingFee] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [query, setQuery] = useState('');
  const [filterCity, setFilterCity] = useState('all');
  const [filterZone, setFilterZone] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadFees = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getDeliveryFees();
      setFees(Array.isArray(response.fees) ? response.fees : []);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load delivery fee areas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadFees(); }, [loadFees]);

  const cities = useMemo(() => [...new Set(fees.map((fee) => fee.city).filter(Boolean))].sort(), [fees]);
  const zones = useMemo(() => [...new Set(fees.map((fee) => fee.zone).filter(Boolean))].sort(), [fees]);
  const filteredFees = useMemo(() => {
    const search = query.trim().toLowerCase();
    return fees.filter((fee) => (
      (filterCity === 'all' || fee.city === filterCity)
      && (filterZone === 'all' || fee.zone === filterZone)
      && (!search || [fee.area_name, fee.city, fee.zone].some((value) => String(value || '').toLowerCase().includes(search)))
    ));
  }, [fees, query, filterCity, filterZone]);

  const beginEdit = (fee) => {
    setEditingFee(fee);
    setEditForm({
      delivery_fee: String(fee.delivery_fee ?? ''),
      eta_minutes: String(fee.eta_minutes ?? ''),
    });
    setError('');
    setNotice('');
  };

  const cancelEdit = () => {
    setEditingFee(null);
    setEditForm(emptyForm);
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (!editingFee || saving) return;
    const deliveryFee = Number(editForm.delivery_fee);
    const etaMinutes = Number(editForm.eta_minutes);
    if (!Number.isFinite(deliveryFee) || deliveryFee < 0 || !Number.isInteger(etaMinutes) || etaMinutes < 1) {
      setError('Enter a delivery fee of zero or more and an ETA of at least one minute.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updateDeliveryFee(editingFee.area_name, {
        delivery_fee: deliveryFee,
        eta_minutes: etaMinutes,
      });
      setNotice(`Delivery fee for ${editingFee.area_name} was updated.`);
      cancelEdit();
      await loadFees();
    } catch (saveError) {
      setError(saveError.message || 'Unable to update this delivery fee.');
    } finally {
      setSaving(false);
    }
  };

  const panel = `rounded-2xl border ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#16181D]'}`;
  const primaryText = isLight ? 'text-gray-900' : 'text-white';
  const secondaryText = isLight ? 'text-gray-600' : 'text-gray-400';

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6">
      <AdminBackButton />
      <header className={`${panel} flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#C9A84C]/15 text-[#C9A84C]"><Truck size={23} /></span>
          <div>
            <h1 className={`font-display text-2xl font-bold sm:text-3xl ${primaryText}`}>Delivery fees</h1>
            <p className={`mt-1 text-sm ${secondaryText}`}>Manage delivery-area prices and estimated delivery times.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadFees}
          disabled={loading}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 sm:w-auto ${isLight ? 'border-gray-200 text-gray-700 hover:bg-gray-50' : 'border-white/10 text-gray-200 hover:bg-white/5'}`}
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-500">{notice}</p>}

      <section className={`${panel} p-4 sm:p-5`}>
        <div className="grid gap-3 md:grid-cols-[minmax(240px,1fr)_minmax(160px,220px)_minmax(140px,180px)]">
          <label className="relative">
            <span className="sr-only">Search delivery areas</span>
            <Search size={16} className={`absolute left-3 top-1/2 -translate-y-1/2 ${secondaryText}`} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search area, city, or zone" className="input-field w-full pl-9" />
          </label>
          <select value={filterCity} onChange={(event) => setFilterCity(event.target.value)} className="input-field">
            <option value="all">All cities</option>
            {cities.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
          <select value={filterZone} onChange={(event) => setFilterZone(event.target.value)} className="input-field">
            <option value="all">All zones</option>
            {zones.map((zone) => <option key={zone} value={zone}>Zone {zone}</option>)}
          </select>
        </div>
      </section>

      <section className={`${panel} overflow-hidden`}>
        {loading ? (
          <p className={`p-8 text-center text-sm ${secondaryText}`}>Loading delivery areas…</p>
        ) : filteredFees.length === 0 ? (
          <p className={`p-8 text-center text-sm ${secondaryText}`}>{fees.length ? 'No delivery areas match these filters.' : 'No delivery areas were returned by the backend.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className={isLight ? 'bg-gray-50 text-gray-500' : 'bg-black/20 text-gray-400'}>
                <tr>
                  <th className="px-5 py-4 font-semibold">Area</th>
                  <th className="px-5 py-4 font-semibold">City</th>
                  <th className="px-5 py-4 font-semibold">Zone</th>
                  <th className="px-5 py-4 font-semibold">Fee (NPR)</th>
                  <th className="px-5 py-4 font-semibold">ETA</th>
                  <th className="px-5 py-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-white/5'}`}>
                {filteredFees.map((fee) => (
                  <tr key={fee.id || fee.area_name}>
                    {editingFee?.id === fee.id ? (
                      <td colSpan={6} className="p-4">
                        <form onSubmit={saveEdit} className={`grid items-end gap-3 rounded-xl p-4 sm:grid-cols-[1fr_180px_150px_auto_auto] ${isLight ? 'bg-gray-50' : 'bg-black/20'}`}>
                          <div>
                            <p className={`mb-1 text-xs ${secondaryText}`}>Editing area</p>
                            <p className={`font-semibold ${primaryText}`}>{fee.area_name}, {fee.city}</p>
                          </div>
                          <label className={`text-xs ${secondaryText}`}>Fee (NPR)
                            <input type="number" min="0" step="0.01" required value={editForm.delivery_fee} onChange={(event) => setEditForm({ ...editForm, delivery_fee: event.target.value })} className="input-field mt-1 w-full" />
                          </label>
                          <label className={`text-xs ${secondaryText}`}>ETA (minutes)
                            <input type="number" min="1" step="1" required value={editForm.eta_minutes} onChange={(event) => setEditForm({ ...editForm, eta_minutes: event.target.value })} className="input-field mt-1 w-full" />
                          </label>
                          <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C9A84C] px-4 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#D9B85C] disabled:opacity-50">
                            <Save size={15} /> {saving ? 'Saving…' : 'Save'}
                          </button>
                          <button type="button" onClick={cancelEdit} disabled={saving} className={`inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${isLight ? 'border-gray-300' : 'border-white/15'}`}>
                            <X size={15} /> Cancel
                          </button>
                        </form>
                      </td>
                    ) : (
                      <>
                        <td className={`px-5 py-4 font-semibold ${primaryText}`}>{fee.area_name}</td>
                        <td className={`px-5 py-4 ${secondaryText}`}>{fee.city}</td>
                        <td className={`px-5 py-4 ${secondaryText}`}>{fee.zone || '—'}</td>
                        <td className={`px-5 py-4 font-semibold ${primaryText}`}>NPR {Number(fee.delivery_fee || 0).toLocaleString()}</td>
                        <td className={`px-5 py-4 ${secondaryText}`}>{fee.eta_minutes || '—'} min</td>
                        <td className="px-5 py-4 text-right">
                          <button type="button" onClick={() => beginEdit(fee)} className="rounded-lg bg-[#C9A84C] px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-[#D9B85C]">Edit</button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && fees.length > 0 && (
          <p className={`border-t px-5 py-3 text-xs ${isLight ? 'border-gray-100 text-gray-500' : 'border-white/5 text-gray-500'}`}>
            Showing {filteredFees.length} of {fees.length} areas. Checkout quotes continue to use the server-calculated road-distance fee.
          </p>
        )}
      </section>
    </div>
  );
}
