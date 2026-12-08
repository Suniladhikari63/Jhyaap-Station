import { useEffect, useMemo, useState } from 'react';
import { Activity, ClipboardList, CreditCard, Package, Plus, RefreshCw, Save, ShoppingCart, X } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useAuth } from '@/contexts/AuthContext';
import { useThemeStore } from '@/store/themeStore';
import { useCatalogStore } from '@/store/catalogStore';
import { hasAdminPermission } from '@/lib/adminPermissions';
import AdminWorkflowLinks from '@/components/admin/AdminWorkflowLinks';
import {
  archiveAdminSupplier,
  createAdminFinanceEntry,
  createAdminPosSale,
  createAdminPurchaseOrder,
  createAdminRiderCodSettlement,
  createAdminSupplier,
  getAdminAuditLog,
  getAdminFinanceEntries,
  getAdminPosSales,
  getAdminPurchaseOrders,
  getAdminRiderCodOrders,
  getAdminRiderCodSettlements,
  getAdminSuppliers,
  getBackendCustomers,
  getBackendOrders,
  updateAdminFinanceEntryStatus,
  updateAdminPurchaseOrderStatus,
  updateAdminRiderCodSettlementStatus,
  updateAdminSupplier,
} from '@/lib/backendAPI';

const today = () => new Date().toISOString().slice(0, 10);
const emptySupplier = { name: '', contact_name: '', phone: '', email: '', address: '', notes: '' };
const emptyFinance = { entry_type: 'expense', category: '', description: '', amount: '', due_date: '', reference: '', notes: '' };
const statusClass = (status) => {
  if (['paid', 'received', 'reconciled'].includes(status)) return 'bg-emerald-500/10 text-emerald-600';
  if (['cancelled', 'void'].includes(status)) return 'bg-red-500/10 text-red-500';
  return 'bg-amber-500/10 text-amber-600';
};

function formatDate(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString();
}

function formatMoney(value) {
  return `Rs ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export default function AdminOperationsPage({ module }) {
  const { user } = useAuth();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const products = useCatalogStore((state) => state.products);
  const fetchProducts = useCatalogStore((state) => state.fetchProducts);
  const [suppliers, setSuppliers] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [posSales, setPosSales] = useState([]);
  const [onlineOrders, setOnlineOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [riderCodOrders, setRiderCodOrders] = useState([]);
  const [riderCodSettlements, setRiderCodSettlements] = useState([]);
  const [financeEntries, setFinanceEntries] = useState([]);
  const [auditEntries, setAuditEntries] = useState([]);
  const [supplierForm, setSupplierForm] = useState(emptySupplier);
  const [editingSupplierId, setEditingSupplierId] = useState('');
  const [purchaseOrderForm, setPurchaseOrderForm] = useState({ supplier_id: '', notes: '' });
  const [purchaseItems, setPurchaseItems] = useState([{ product_id: '', quantity: '1', unit_cost: '' }]);
  const [posForm, setPosForm] = useState({ customer_id: '', walk_in_name: '', phone: '', payment_method: 'cash', notes: '' });
  const [posItems, setPosItems] = useState([{ product_id: '', quantity: '1' }]);
  const [riderCodForm, setRiderCodForm] = useState({ rider_id: '', settlement_date: today(), reference: '', notes: '' });
  const [riderCodAmounts, setRiderCodAmounts] = useState({});
  const [financeForm, setFinanceForm] = useState(emptyFinance);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canWriteInventory = hasAdminPermission(user?.role, 'inventory:write');
  const canWriteOrders = hasAdminPermission(user?.role, 'orders:write');
  const canWriteFinance = hasAdminPermission(user?.role, 'finance:write');
  const canReadOrders = hasAdminPermission(user?.role, 'orders:read');
  const canReadCustomers = hasAdminPermission(user?.role, 'customers:read');
  const panelClass = `rounded-xl border ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#15171c]'}`;
  const inputClass = `h-10 w-full rounded-lg border px-3 text-sm outline-none focus:border-[#C9A84C] ${isLight ? 'border-gray-200 bg-white text-gray-900' : 'border-white/10 bg-[#1a1d23] text-gray-100'}`;
  const secondaryText = isLight ? 'text-gray-500' : 'text-gray-400';
  const titleText = isLight ? 'text-gray-900' : 'text-white';

  const title = {
    suppliers: ['Suppliers & purchase orders', 'Manage vendors and record purchase orders; receiving an ordered PO updates Inventory & stock automatically.', Package],
    pos: ['Sales / POS', 'Record in-store sales against current product prices and inventory.', ShoppingCart],
    settlements: ['Rider COD settlements', 'Reconcile cash and rider-QR collections by rider and order; mark remittances paid when received by the business.', CreditCard],
    expenses: ['Expenses & dues', 'Track expenses, payables, and receivables through their open and paid lifecycle.', Activity],
    audit: ['Audit log', 'Review administrative changes recorded by the system.', ClipboardList],
  }[module] || ['Admin operations', 'Manage station operations.', Activity];
  const TitleIcon = title[2];
  const workflowItems = {
    suppliers: [
      { label: 'Review stock', path: 'inventory', permission: 'inventory:write' },
      { label: 'Manage products', path: 'products', permission: 'products:read' },
    ],
    pos: [
      { label: 'View website orders', path: 'orders', permission: 'orders:read' },
      { label: 'Review revenue', path: 'revenue', permission: 'reports:read' },
    ],
    settlements: [
      { label: 'Revenue & reports', path: 'revenue', permission: 'reports:read' },
      { label: 'Related orders', path: 'orders', permission: 'orders:read' },
    ],
    expenses: [{ label: 'Revenue & reports', path: 'revenue', permission: 'reports:read' }],
  }[module] || [];

  async function loadData({ refreshProducts = false } = {}) {
    setLoading(true);
    setError('');
    try {
      if (module === 'suppliers') {
        void fetchProducts(refreshProducts);
        const [supplierRows, poRows] = await Promise.all([
          getAdminSuppliers(),
          getAdminPurchaseOrders(),
        ]);
        setSuppliers(supplierRows);
        setPurchaseOrders(poRows);
        if (!purchaseOrderForm.supplier_id && supplierRows[0]) {
          setPurchaseOrderForm((current) => ({ ...current, supplier_id: supplierRows[0].id }));
        }
      } else if (module === 'pos') {
        void fetchProducts(refreshProducts);
        const [sales, customerRows, orderRows] = await Promise.all([
          getAdminPosSales(),
          canReadCustomers ? getBackendCustomers() : Promise.resolve([]),
          canReadOrders ? getBackendOrders() : Promise.resolve([]),
        ]);
        setPosSales(sales);
        setCustomers(customerRows);
        setOnlineOrders(orderRows);
      } else if (module === 'settlements') {
        const [codOrders, codSettlements] = await Promise.all([
          getAdminRiderCodOrders(),
          getAdminRiderCodSettlements(),
        ]);
        setRiderCodOrders(codOrders);
        setRiderCodSettlements(codSettlements);
        setRiderCodAmounts((current) => {
          const next = { ...current };
          for (const order of codOrders) {
            if (!next[order.id]) {
              next[order.id] = {
                cash_amount: String(order.cash_available || 0),
                online_amount: String(order.online_available || 0),
              };
            }
          }
          return next;
        });
        if (!riderCodForm.rider_id && codOrders[0]?.rider_id) {
          setRiderCodForm((current) => ({ ...current, rider_id: codOrders[0].rider_id }));
        }
      } else if (module === 'expenses') {
        setFinanceEntries(await getAdminFinanceEntries());
      } else if (module === 'audit') {
        setAuditEntries(await getAdminAuditLog());
      }
    } catch (loadError) {
      console.error(`Admin ${module} data could not be loaded:`, loadError);
      setError(loadError.message || 'Unable to load this section.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, [module, canReadCustomers, canReadOrders]);

  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const salesHistory = useMemo(() => [
    ...posSales.map((sale) => ({ ...sale, source: 'POS', recordId: `pos-${sale.id}` })),
    ...onlineOrders.map((order) => ({ ...order, source: 'Website', recordId: `website-${order.id}` })),
  ].sort((first, second) => new Date(second.created_at || 0) - new Date(first.created_at || 0)), [posSales, onlineOrders]);

  const handleSupplierSave = async (event) => {
    event.preventDefault();
    if (!supplierForm.name.trim()) return setError('Enter a supplier name.');
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingSupplierId) {
        await updateAdminSupplier(editingSupplierId, supplierForm);
        setNotice('Supplier details updated.');
      } else {
        await createAdminSupplier(supplierForm);
        setNotice('Supplier added.');
      }
      setSupplierForm(emptySupplier);
      setEditingSupplierId('');
      await loadData();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePurchaseOrder = async (event) => {
    event.preventDefault();
    const items = purchaseItems.map((item) => ({
      product_id: item.product_id,
      quantity: Number(item.quantity),
      unit_cost: Number(item.unit_cost),
    }));
    if (!purchaseOrderForm.supplier_id || purchaseItems.some((item) => !item.unit_cost.trim()) || items.some((item) => !item.product_id || !Number.isInteger(item.quantity) || item.quantity < 1 || !Number.isFinite(item.unit_cost) || item.unit_cost < 0)) {
      return setError('Choose a supplier and complete every product, quantity, and unit cost.');
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await createAdminPurchaseOrder({ ...purchaseOrderForm, items });
      setPurchaseItems([{ product_id: '', quantity: '1', unit_cost: '' }]);
      setPurchaseOrderForm((current) => ({ ...current, notes: '' }));
      setNotice('Purchase order saved as a draft.');
      await loadData();
    } catch (saveError) {
      setError(saveError.message || 'Unable to create the purchase order.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePosSale = async (event) => {
    event.preventDefault();
    const items = posItems.map((item) => ({ product_id: item.product_id, quantity: Number(item.quantity) }));
    if (items.some((item) => !item.product_id || !Number.isInteger(item.quantity) || item.quantity < 1)) {
      return setError('Choose a product and valid whole-number quantity for each line.');
    }
    if (!posForm.customer_id && !posForm.walk_in_name.trim()) {
      return setError('Select an existing customer or enter a walk-in customer name.');
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await createAdminPosSale({ ...posForm, items });
      setPosSales((current) => [saved, ...current]);
      setPosForm({ customer_id: '', walk_in_name: '', phone: '', payment_method: 'cash', notes: '' });
      setPosItems([{ product_id: '', quantity: '1' }]);
      setNotice(`Sale ${saved.order_number ? `#${saved.order_number}` : ''} recorded and stock updated.`);
    } catch (saveError) {
      setError(saveError.message || 'Unable to record this sale.');
    } finally {
      setSaving(false);
    }
  };

  const handleSettlementSave = async (event) => {
    event.preventDefault();
    const items = riderCodOrders
      .filter((order) => order.rider_id === riderCodForm.rider_id)
      .map((order) => ({
        order_id: order.id,
        cash_amount: Number(riderCodAmounts[order.id]?.cash_amount || 0),
        online_amount: Number(riderCodAmounts[order.id]?.online_amount || 0),
      }))
      .filter((item) => item.cash_amount > 0 || item.online_amount > 0);
    if (!riderCodForm.rider_id) return setError('Select the rider who is remitting COD collections.');
    if (!items.length) return setError('Enter a cash or rider-QR amount for at least one delivered COD order.');
    if (items.some((item) => !Number.isFinite(item.cash_amount) || !Number.isFinite(item.online_amount) || item.cash_amount < 0 || item.online_amount < 0)) {
      return setError('Settlement amounts must be valid non-negative amounts.');
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await createAdminRiderCodSettlement({ ...riderCodForm, items });
      setRiderCodAmounts({});
      setNotice('Rider remittance recorded as pending. Mark it paid after the amount reaches the business.');
      await loadData();
    } catch (saveError) {
      setError(saveError.message || 'Unable to record settlement.');
    } finally {
      setSaving(false);
    }
  };

  const handleFinanceSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await createAdminFinanceEntry({ ...financeForm, amount: Number(financeForm.amount) });
      setFinanceForm(emptyFinance);
      setNotice('Finance entry recorded.');
      await loadData();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save finance entry.');
    } finally {
      setSaving(false);
    }
  };

  const changeRecordStatus = async (save, id, status, label) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await save(id, status);
      setNotice(label);
      await loadData();
    } catch (saveError) {
      setError(saveError.message || 'Unable to update this record.');
    } finally {
      setSaving(false);
    }
  };

  const productLineEditor = (lines, setLines, includeCost) => (
    <div className="space-y-2">
      {lines.map((line, index) => (
        <div key={`${index}-${line.product_id}`} className="grid grid-cols-[minmax(0,1fr)_86px_100px_34px] gap-2">
          <select
            aria-label={`Product ${index + 1}`}
            value={line.product_id}
            onChange={(event) => setLines((current) => current.map((item, lineIndex) => lineIndex === index
              ? { ...item, product_id: event.target.value, ...(includeCost ? { unit_cost: '' } : {}) }
              : item))}
            className={inputClass}
          >
            <option value="">Select product</option>
            {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
          </select>
          <input
            aria-label={`Quantity ${index + 1}`}
            type="number"
            min="1"
            step="1"
            value={line.quantity}
            onChange={(event) => setLines((current) => current.map((item, lineIndex) => lineIndex === index ? { ...item, quantity: event.target.value } : item))}
            className={inputClass}
            placeholder="Qty"
          />
          {includeCost ? (
            <input
              aria-label={`Unit cost ${index + 1}`}
              type="number"
              min="0"
              step="0.01"
              value={line.unit_cost}
              onChange={(event) => setLines((current) => current.map((item, lineIndex) => lineIndex === index ? { ...item, unit_cost: event.target.value } : item))}
              className={inputClass}
              placeholder="Unit cost"
            />
          ) : (
            <span className={`flex items-center text-xs ${secondaryText}`}>
              {line.product_id ? formatMoney(productById.get(line.product_id)?.price) : '—'}
            </span>
          )}
          <button
            type="button"
            aria-label={`Remove product line ${index + 1}`}
            onClick={() => setLines((current) => current.length > 1 ? current.filter((_, lineIndex) => lineIndex !== index) : current)}
            className={`flex h-10 items-center justify-center rounded-lg border ${isLight ? 'border-gray-200 text-gray-500' : 'border-white/10 text-gray-400'}`}
          >
            <X size={15} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setLines((current) => [...current, includeCost ? { product_id: '', quantity: '1', unit_cost: '' } : { product_id: '', quantity: '1' }])}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C9A84C]"
      >
        <Plus size={14} /> Add product
      </button>
    </div>
  );

  const renderSuppliers = () => (
    <>
      <div className={`rounded-xl border p-4 text-sm ${isLight ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-amber-400/20 bg-amber-400/5 text-amber-100'}`}>
        <strong>How this differs from Inventory & stock:</strong> use this section to manage supplier contacts and create purchase orders. When an ordered PO is received, its quantities are added to stock and recorded in the inventory movement history. Use Inventory & stock for current on-hand counts, manual corrections, availability, low stock, and movement history.
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <form onSubmit={handleSupplierSave} className={`${panelClass} space-y-3 p-4`}>
          <h2 className={`font-semibold ${titleText}`}>{editingSupplierId ? 'Edit supplier' : 'Add supplier'}</h2>
          <input required maxLength={160} value={supplierForm.name} onChange={(event) => setSupplierForm({ ...supplierForm, name: event.target.value })} className={inputClass} placeholder="Supplier name" />
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={supplierForm.contact_name} onChange={(event) => setSupplierForm({ ...supplierForm, contact_name: event.target.value })} className={inputClass} placeholder="Contact person" />
            <input value={supplierForm.phone} onChange={(event) => setSupplierForm({ ...supplierForm, phone: event.target.value })} className={inputClass} placeholder="Phone" />
          </div>
          <input type="email" value={supplierForm.email} onChange={(event) => setSupplierForm({ ...supplierForm, email: event.target.value })} className={inputClass} placeholder="Email" />
          <input value={supplierForm.address} onChange={(event) => setSupplierForm({ ...supplierForm, address: event.target.value })} className={inputClass} placeholder="Address" />
          <textarea value={supplierForm.notes} onChange={(event) => setSupplierForm({ ...supplierForm, notes: event.target.value })} className={`${inputClass} h-20 py-2`} placeholder="Notes" />
          <div className="flex gap-2">
            <button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C9A84C] px-4 text-sm font-bold text-black disabled:opacity-50"><Save size={15} />{saving ? 'Saving…' : editingSupplierId ? 'Save changes' : 'Add supplier'}</button>
            {editingSupplierId && <button type="button" onClick={() => { setEditingSupplierId(''); setSupplierForm(emptySupplier); }} className={`rounded-lg border px-4 text-sm ${secondaryText}`}>Cancel</button>}
          </div>
        </form>

        <form onSubmit={handleCreatePurchaseOrder} className={`${panelClass} space-y-3 p-4`}>
          <h2 className={`font-semibold ${titleText}`}>Create purchase order</h2>
          <select required value={purchaseOrderForm.supplier_id} onChange={(event) => setPurchaseOrderForm({ ...purchaseOrderForm, supplier_id: event.target.value })} className={inputClass}>
            <option value="">Choose supplier</option>
            {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
          </select>
          {productLineEditor(purchaseItems, setPurchaseItems, true)}
          <textarea value={purchaseOrderForm.notes} onChange={(event) => setPurchaseOrderForm({ ...purchaseOrderForm, notes: event.target.value })} className={`${inputClass} h-16 py-2`} placeholder="Purchase order notes" />
          <button disabled={saving || !suppliers.length} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C9A84C] px-4 text-sm font-bold text-black disabled:opacity-50"><Plus size={15} />{saving ? 'Saving…' : 'Save draft PO'}</button>
        </form>
      </div>
      <section className={`${panelClass} overflow-hidden`}>
        <h2 className={`border-b p-4 font-semibold ${titleText} ${isLight ? 'border-gray-200' : 'border-white/10'}`}>Supplier directory</h2>
        {suppliers.length ? suppliers.map((supplier) => (
          <div key={supplier.id} className={`flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-0 ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
            <div><p className={`text-sm font-semibold ${titleText}`}>{supplier.name}</p><p className={`mt-1 text-xs ${secondaryText}`}>{[supplier.contact_name, supplier.phone, supplier.email].filter(Boolean).join(' · ') || 'No contact details'}</p></div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setEditingSupplierId(supplier.id); setSupplierForm({ ...emptySupplier, ...supplier }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className={`rounded-lg border px-3 py-2 text-xs ${secondaryText}`}>Edit</button>
              <button type="button" disabled={saving} onClick={() => { if (window.confirm(`Archive ${supplier.name}?`)) { setSaving(true); archiveAdminSupplier(supplier.id).then(loadData).catch((e) => setError(e.message || 'Unable to archive supplier.')).finally(() => setSaving(false)); } }} className="rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-500">Archive</button>
            </div>
          </div>
        )) : <p className={`p-6 text-sm ${secondaryText}`}>No suppliers have been added.</p>}
      </section>
      <section className={`${panelClass} overflow-hidden`}>
        <h2 className={`border-b p-4 font-semibold ${titleText} ${isLight ? 'border-gray-200' : 'border-white/10'}`}>Purchase orders</h2>
        {purchaseOrders.length ? purchaseOrders.map((po) => (
          <div key={po.id} className={`flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-0 ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
            <div><p className={`text-sm font-semibold ${titleText}`}>{po.po_number} · {po.supplier_name}</p><p className={`mt-1 text-xs ${secondaryText}`}>{(po.items || []).length} line items · {formatMoney(po.subtotal)} · {formatDate(po.created_at)}</p></div>
            <div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] capitalize ${statusClass(po.status)}`}>{po.status}</span>
              {canWriteInventory && po.status === 'draft' && <button disabled={saving} onClick={() => changeRecordStatus(updateAdminPurchaseOrderStatus, po.id, 'ordered', 'Purchase order marked as ordered.')} className="rounded-lg border px-3 py-2 text-xs">Mark ordered</button>}
              {canWriteInventory && po.status === 'ordered' && <button disabled={saving} onClick={() => changeRecordStatus(updateAdminPurchaseOrderStatus, po.id, 'received', 'PO received; inventory quantities were updated.')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">Receive</button>}
              {canWriteInventory && ['draft', 'ordered'].includes(po.status) && <button disabled={saving} onClick={() => changeRecordStatus(updateAdminPurchaseOrderStatus, po.id, 'cancelled', 'Purchase order cancelled.')} className="rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-500">Cancel</button>}
            </div>
          </div>
        )) : <p className={`p-6 text-sm ${secondaryText}`}>No purchase orders have been created.</p>}
      </section>
    </>
  );

  const renderPos = () => {
    const estimate = posItems.reduce((sum, item) => sum + Number(productById.get(item.product_id)?.price || 0) * Number(item.quantity || 0), 0);
    return (
      <>
        <form onSubmit={handleCreatePosSale} className={`${panelClass} space-y-4 p-4`}>
          <div><h2 className={`font-semibold ${titleText}`}>New in-store sale</h2><p className={`mt-1 text-xs ${secondaryText}`}>Prices are taken from the product catalog; inventory is deducted when the sale is saved.</p></div>
          <div className="grid gap-3 md:grid-cols-2">
            <select value={posForm.customer_id} onChange={(event) => setPosForm({ ...posForm, customer_id: event.target.value, walk_in_name: '' })} className={inputClass}>
              <option value="">Walk-in customer</option>
              {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} · {customer.phone_number}</option>)}
            </select>
            {!posForm.customer_id && <input value={posForm.walk_in_name} onChange={(event) => setPosForm({ ...posForm, walk_in_name: event.target.value })} className={inputClass} placeholder="Walk-in customer name" />}
            <input value={posForm.phone} onChange={(event) => setPosForm({ ...posForm, phone: event.target.value })} className={inputClass} placeholder="Phone (optional)" />
            <select value={posForm.payment_method} onChange={(event) => setPosForm({ ...posForm, payment_method: event.target.value })} className={inputClass}>
              {['cash', 'online', 'card', 'other'].map((method) => <option key={method} value={method}>{method[0].toUpperCase() + method.slice(1)}</option>)}
            </select>
          </div>
          {productLineEditor(posItems, setPosItems, false)}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <p className={`font-bold ${titleText}`}>Estimated total: {formatMoney(estimate)}</p>
            <button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C9A84C] px-4 text-sm font-bold text-black disabled:opacity-50"><ShoppingCart size={15} />{saving ? 'Recording…' : 'Record sale'}</button>
          </div>
        </form>
        <section className={`${panelClass} overflow-hidden`}>
          <div className={`border-b p-4 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
            <h2 className={`font-semibold ${titleText}`}>Sales history · {salesHistory.length}</h2>
            <p className={`mt-1 text-xs ${secondaryText}`}>{canReadOrders ? 'Website orders and walk-in POS sales, newest first.' : 'Showing POS sales. Website orders require order-reading access.'}</p>
          </div>
          {salesHistory.length ? salesHistory.map((sale) => (
            <div key={sale.recordId} className={`flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-0 ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
              <div>
                <p className={`text-sm font-semibold ${titleText}`}>{sale.source} #{sale.order_number || String(sale.id).slice(-8)} · {sale.customer_name || 'Walk-in'}</p>
                <p className={`mt-1 text-xs ${secondaryText}`}>{(sale.items || []).length} lines · {String(sale.payment_method || 'cash').toUpperCase()} · {formatDate(sale.created_at)}{sale.payment_status ? ` · Payment ${String(sale.payment_status).replace(/_/g, ' ')}` : ''}{sale.status ? ` · ${String(sale.status).replace(/_/g, ' ')}` : ''}</p>
              </div>
              <p className={`text-sm font-bold ${titleText}`}>{formatMoney(sale.total)}</p>
            </div>
          )) : <p className={`p-6 text-sm ${secondaryText}`}>No sales are recorded yet.</p>}
        </section>
      </>
    );
  };

  const renderSettlements = () => (
    <>
      <div className={`rounded-xl border p-4 text-sm ${isLight ? 'border-blue-200 bg-blue-50 text-blue-900' : 'border-blue-400/20 bg-blue-400/5 text-blue-100'}`}>
        Record what each rider returns to the business against the cash and rider-QR payments collected for delivered website COD orders. A record stays pending until you confirm the funds are received; customer order payment status is tracked separately.
      </div>
      {canWriteFinance && (
        <form onSubmit={handleSettlementSave} className={`${panelClass} space-y-4 p-4`}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className={`text-xs ${secondaryText}`}>Rider
              <select required value={riderCodForm.rider_id} onChange={(event) => setRiderCodForm({ ...riderCodForm, rider_id: event.target.value })} className={`${inputClass} mt-1`}>
                <option value="">Select rider</option>
                {[...new Map(riderCodOrders.filter((order) => order.rider_id).map((order) => [order.rider_id, order.rider_name])).entries()].map(([id, name]) => <option key={id} value={id}>{name || id}</option>)}
              </select>
            </label>
            <label className={`text-xs ${secondaryText}`}>Settlement date
              <input required type="date" value={riderCodForm.settlement_date} onChange={(event) => setRiderCodForm({ ...riderCodForm, settlement_date: event.target.value })} className={`${inputClass} mt-1`} />
            </label>
            <input value={riderCodForm.reference} onChange={(event) => setRiderCodForm({ ...riderCodForm, reference: event.target.value })} className={inputClass} placeholder="Receipt / reference" />
            <input value={riderCodForm.notes} onChange={(event) => setRiderCodForm({ ...riderCodForm, notes: event.target.value })} className={inputClass} placeholder="Notes" />
          </div>
          <section className={`overflow-x-auto rounded-lg border ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
            <div className={`grid min-w-[640px] grid-cols-[minmax(130px,1.3fr)_repeat(4,minmax(100px,1fr))] gap-2 px-3 py-2 text-[10px] font-bold uppercase ${isLight ? 'bg-gray-50 text-gray-500' : 'bg-white/5 text-gray-400'}`}>
              <span>Order / customer</span><span>Cash collected</span><span>QR collected</span><span>Cash available</span><span>QR available</span>
            </div>
            {riderCodOrders.filter((order) => order.rider_id === riderCodForm.rider_id).map((order) => (
              <div key={order.id} className={`grid min-w-[640px] grid-cols-[minmax(130px,1.3fr)_repeat(4,minmax(100px,1fr))] items-center gap-2 border-t px-3 py-3 ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
                <div className="min-w-0">
                  <p className={`truncate text-xs font-semibold ${titleText}`}>#{order.order_number || order.id.slice(-8)} · {order.customer_name || 'Customer'}</p>
                  <p className={`mt-1 text-[10px] ${secondaryText}`}>{formatDate(order.created_at)}</p>
                </div>
                <span className={`text-xs ${secondaryText}`}>{formatMoney(order.cash_collected)}</span>
                <span className={`text-xs ${secondaryText}`}>{formatMoney(order.online_collected)}</span>
                <input aria-label={`Cash remitted for order ${order.order_number || order.id}`} type="number" min="0" max={order.cash_available} step="0.01" value={riderCodAmounts[order.id]?.cash_amount ?? '0'} onChange={(event) => setRiderCodAmounts((current) => ({ ...current, [order.id]: { ...current[order.id], cash_amount: event.target.value } }))} className={inputClass} />
                <input aria-label={`QR remitted for order ${order.order_number || order.id}`} type="number" min="0" max={order.online_available} step="0.01" value={riderCodAmounts[order.id]?.online_amount ?? '0'} onChange={(event) => setRiderCodAmounts((current) => ({ ...current, [order.id]: { ...current[order.id], online_amount: event.target.value } }))} className={inputClass} />
              </div>
            ))}
            {!riderCodOrders.some((order) => order.rider_id === riderCodForm.rider_id) && <p className={`p-5 text-sm ${secondaryText}`}>No delivered website COD collections are awaiting this rider’s settlement.</p>}
          </section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={`text-xs ${secondaryText}`}>Available amounts exclude pending or paid remittances and cannot be allocated twice.</p>
            <button disabled={saving || !canWriteFinance} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C9A84C] px-4 text-sm font-bold text-black disabled:opacity-50"><Plus size={15} />{saving ? 'Saving…' : 'Record pending remittance'}</button>
          </div>
        </form>
      )}
      <section className={`${panelClass} overflow-hidden`}>
        <h2 className={`border-b p-4 font-semibold ${titleText} ${isLight ? 'border-gray-200' : 'border-white/10'}`}>Settlement history</h2>
        {riderCodSettlements.length ? riderCodSettlements.map((row) => (
          <div key={row.id} className={`flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-0 ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
            <div><p className={`text-sm font-semibold ${titleText}`}>{row.rider_name} · Cash {formatMoney(row.cash_amount)} · Rider QR {formatMoney(row.online_amount)}</p><p className={`mt-1 text-xs ${secondaryText}`}>{formatDate(row.settlement_date)} · {(row.items || []).length} orders{row.reference ? ` · ${row.reference}` : ''}</p></div>
            <div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] capitalize ${statusClass(row.status)}`}>{row.status}</span>{canWriteFinance && row.status === 'pending' && <><button disabled={saving} onClick={() => changeRecordStatus(updateAdminRiderCodSettlementStatus, row.id, 'paid', 'Rider remittance marked paid. Revenue totals refreshed.')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">Mark paid</button><button disabled={saving} onClick={() => changeRecordStatus(updateAdminRiderCodSettlementStatus, row.id, 'void', 'Rider remittance voided.')} className="rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-500">Void</button></>}</div>
          </div>
        )) : <p className={`p-6 text-sm ${secondaryText}`}>No rider COD remittances recorded yet.</p>}
      </section>
    </>
  );

  const renderExpenses = () => (
    <>
      {canWriteFinance && (
        <form onSubmit={handleFinanceSave} className={`${panelClass} grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3`}>
          <h2 className={`md:col-span-2 xl:col-span-3 font-semibold ${titleText}`}>Add expense or due</h2>
          <select value={financeForm.entry_type} onChange={(event) => setFinanceForm({ ...financeForm, entry_type: event.target.value })} className={inputClass}>{[['expense', 'Expense'], ['payable', 'Payable'], ['receivable', 'Receivable']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <input required value={financeForm.category} onChange={(event) => setFinanceForm({ ...financeForm, category: event.target.value })} className={inputClass} placeholder="Category" />
          <input required type="number" min="0.01" step="0.01" value={financeForm.amount} onChange={(event) => setFinanceForm({ ...financeForm, amount: event.target.value })} className={inputClass} placeholder="Amount (Rs)" />
          <input required value={financeForm.description} onChange={(event) => setFinanceForm({ ...financeForm, description: event.target.value })} className={inputClass} placeholder="Description" />
          <label className={`text-xs ${secondaryText}`}>Due date<input type="date" value={financeForm.due_date} onChange={(event) => setFinanceForm({ ...financeForm, due_date: event.target.value })} className={`${inputClass} mt-1`} /></label>
          <input value={financeForm.reference} onChange={(event) => setFinanceForm({ ...financeForm, reference: event.target.value })} className={inputClass} placeholder="Reference" />
          <input value={financeForm.notes} onChange={(event) => setFinanceForm({ ...financeForm, notes: event.target.value })} className={inputClass} placeholder="Notes" />
          <button disabled={saving} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#C9A84C] px-4 text-sm font-bold text-black disabled:opacity-50"><Plus size={15} />{saving ? 'Saving…' : 'Add record'}</button>
        </form>
      )}
      <section className={`${panelClass} overflow-hidden`}>
        <h2 className={`border-b p-4 font-semibold ${titleText} ${isLight ? 'border-gray-200' : 'border-white/10'}`}>Finance ledger</h2>
        {financeEntries.length ? financeEntries.map((row) => (
          <div key={row.id} className={`flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-0 ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
            <div><p className={`text-sm font-semibold capitalize ${titleText}`}>{row.entry_type} · {row.category}</p><p className={`mt-1 text-xs ${secondaryText}`}>{row.description} · {row.due_date ? `Due ${formatDate(row.due_date)}` : 'No due date'}</p></div>
            <div className="flex items-center gap-2"><strong className={`text-sm ${titleText}`}>{formatMoney(row.amount)}</strong><span className={`rounded-full px-2.5 py-1 text-[10px] capitalize ${statusClass(row.status)}`}>{row.status}</span>{canWriteFinance && row.status === 'open' && <><button disabled={saving} onClick={() => changeRecordStatus(updateAdminFinanceEntryStatus, row.id, 'paid', 'Finance record marked paid.')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">Mark paid</button><button disabled={saving} onClick={() => changeRecordStatus(updateAdminFinanceEntryStatus, row.id, 'cancelled', 'Finance record cancelled.')} className="rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-500">Cancel</button></>}</div>
          </div>
        )) : <p className={`p-6 text-sm ${secondaryText}`}>No expenses or dues recorded.</p>}
      </section>
    </>
  );

  const renderAudit = () => (
    <section className={`${panelClass} overflow-hidden`}>
      <div className={`flex items-center justify-between border-b p-4 ${isLight ? 'border-gray-200' : 'border-white/10'}`}><h2 className={`font-semibold ${titleText}`}>Recent administrative activity</h2><button type="button" onClick={() => loadData({ refreshProducts: true })} className={`inline-flex items-center gap-2 text-xs ${secondaryText}`}><RefreshCw size={14} /> Refresh</button></div>
      {auditEntries.length ? auditEntries.map((entry) => (
        <article key={entry.id} className={`grid gap-2 border-b p-4 last:border-0 md:grid-cols-[170px_150px_minmax(0,1fr)] ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
          <p className={`text-xs ${secondaryText}`}>{formatDate(entry.created_at)}</p>
          <p className={`text-xs font-semibold capitalize ${titleText}`}>{entry.actor_name} · {entry.action.replace(/_/g, ' ')}</p>
          <div><p className={`text-xs ${titleText}`}>{entry.entity_type} {entry.entity_id ? `#${entry.entity_id.slice(0, 12)}` : ''}</p><pre className={`mt-1 whitespace-pre-wrap break-words text-[10px] ${secondaryText}`}>{JSON.stringify(entry.details || {}, null, 2)}</pre></div>
        </article>
      )) : <p className={`p-6 text-sm ${secondaryText}`}>No admin activity has been recorded yet.</p>}
    </section>
  );

  return (
    <main className="mx-auto w-full max-w-screen-2xl space-y-4">
      <AdminBackButton />
      <header className={`${panelClass} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C9A84C]/15 text-[#C9A84C]"><TitleIcon size={20} /></span>
          <div><h1 className={`text-xl font-bold ${titleText}`}>{title[0]}</h1><p className={`mt-1 text-xs ${secondaryText}`}>{title[1]}</p></div>
        </div>
        <button type="button" onClick={() => loadData({ refreshProducts: true })} disabled={loading} className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-300'}`}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} />Refresh</button>
      </header>
      <AdminWorkflowLinks items={workflowItems} />
      {error && <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-600">{notice}</p>}
      {loading ? <p className={`p-8 text-center text-sm ${secondaryText}`}>Loading section…</p> : (
        <div className="space-y-4">
          {module === 'suppliers' && renderSuppliers()}
          {module === 'pos' && renderPos()}
          {module === 'settlements' && renderSettlements()}
          {module === 'expenses' && renderExpenses()}
          {module === 'audit' && renderAudit()}
        </div>
      )}
    </main>
  );
}
