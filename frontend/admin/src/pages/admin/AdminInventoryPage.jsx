import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Package, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useCatalogStore } from '@/store/catalogStore';
import { adminPath } from '@/lib/adminRoutes';
import { createInventoryMovement, getInventoryMovements, setInventoryStock } from '@/lib/backendAPI';
import { useThemeStore } from '@/store/themeStore';

const movementLabel = {
  add: 'Stock added',
  subtract: 'Stock removed',
  sale: 'Customer order',
  return: 'Order cancelled',
};

export default function AdminInventoryPage() {
  const products = useCatalogStore((state) => state.products);
  const fetchProducts = useCatalogStore((state) => state.fetchProducts);
  const productsLoading = useCatalogStore((state) => state.isLoading);
  const updateProduct = useCatalogStore((state) => state.updateProduct);
  const [movements, setMovements] = useState([]);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [stockCounts, setStockCounts] = useState({});
  const [stockReasons, setStockReasons] = useState({});
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savingStock, setSavingStock] = useState('');
  const [savingAvailability, setSavingAvailability] = useState('');
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const mutedTextClass = isLight ? 'text-gray-700' : 'text-gray-300';
  const subtleTextClass = isLight ? 'text-gray-600' : 'text-gray-400';

  const trackedProducts = useMemo(
    () => products.filter((product) => product.stockQuantity != null),
    [products],
  );
  const lowStockCount = trackedProducts.filter((product) => product.stockQuantity <= 5).length;
  const filteredProducts = useMemo(() => products.filter((product) => {
    const query = search.trim().toLowerCase();
    return !query
      || String(product.name || '').toLowerCase().includes(query)
      || String(product.brand || '').toLowerCase().includes(query);
  }), [products, search]);
  const pageSize = 50;
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const paginatedProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  const loadMovements = async () => {
    setError('');
    setIsLoading(true);
    try {
      const rows = await getInventoryMovements();
      setMovements(rows);
    } catch (loadError) {
      setError(loadError.message || 'Could not load inventory movements.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
    loadMovements();
  }, []);

  useEffect(() => {
    if (!productId && products.length) setProductId(products[0].id);
  }, [productId, products]);

  const handleMovement = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const amount = Number(quantity);
    if (!productId || !Number.isInteger(amount) || amount <= 0) {
      setError('Choose a product and enter a whole number greater than zero.');
      return;
    }

    setIsSaving(true);
    try {
      const saved = await createInventoryMovement({
        product_id: productId,
        movement_type: 'subtract',
        quantity: amount,
        reason: reason.trim() || null,
      });
      const product = products.find((item) => item.id === productId);
      useCatalogStore.setState((state) => ({
        products: state.products.map((item) => (
          item.id === productId ? { ...item, stockQuantity: saved.new_quantity } : item
        )),
      }));
      setMovements((current) => [{
        ...saved,
        product_name: product?.name || 'Product',
        created_at: new Date().toISOString(),
        created_by: 'admin',
      }, ...current]);
      setQuantity('');
      setReason('');
      setNotice(`Stock updated for ${product?.name || 'the selected product'}.`);
    } catch (saveError) {
      setError(saveError.message || 'Could not record the stock movement.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvailability = async (product) => {
    setError('');
    setSavingAvailability(product.id);
    try {
      await updateProduct(product.id, { inStock: !product.inStock });
    } catch (saveError) {
      setError(saveError.message || 'Could not update website availability.');
    } finally {
      setSavingAvailability('');
    }
  };

  const handleSetStock = async (product, requestedQuantity = stockCounts[product.id]) => {
    setError('');
    setNotice('');
    const amount = Number(requestedQuantity);
    const adjustmentReason = String(stockReasons[product.id] || '').trim();
    if (!Number.isInteger(amount) || amount < 0 || amount > 1000000) {
      setError('Enter a whole stock count between zero and 1,000,000.');
      return;
    }
    if (product.stockQuantity == null || amount > Number(product.stockQuantity)) {
      setError('Inventory increases must be recorded by receiving a supplier purchase order. Use this adjustment only to reduce tracked stock.');
      return;
    }
    if (adjustmentReason.length < 3) {
      setError('Enter a reason of at least 3 characters for the stock adjustment.');
      return;
    }

    setSavingStock(product.id);
    try {
      const saved = await setInventoryStock(product.id, amount, adjustmentReason);
      useCatalogStore.setState((state) => ({
        products: state.products.map((item) => (
          item.id === product.id ? { ...item, stockQuantity: saved.new_quantity } : item
        )),
      }));
      if (saved.id) setMovements((current) => [{ ...saved, created_at: new Date().toISOString(), created_by: 'admin' }, ...current]);
      setStockCounts((current) => ({ ...current, [product.id]: String(saved.new_quantity) }));
      setStockReasons((current) => ({ ...current, [product.id]: '' }));
      setNotice(saved.unchanged
        ? `Stock for ${product.name} is already ${saved.new_quantity}.`
        : `Stock count for ${product.name} set to ${saved.new_quantity}.`);
    } catch (saveError) {
      setError(saveError.message || 'Could not update the stock count.');
    } finally {
      setSavingStock('');
    }
  };

  return (
    <div className="inventory-theme mx-auto w-full max-w-screen-2xl space-y-6 animate-fade-in" data-theme={theme}>
      <AdminBackButton />
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${isLight ? 'text-amber-700' : 'text-[#C9A84C]'}`}>Store operations / Inventory</p>
          <h1 className={`mt-1 font-display text-3xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Inventory</h1>
          <p className={`mt-2 text-sm ${subtleTextClass}`}>
            Every manual adjustment, sale, and cancellation is recorded in the stock ledger.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Link to={adminPath('products/new')} className="btn-primary inline-flex items-center justify-center px-3 py-2 text-sm">Add product</Link>
          <Link to={adminPath('products')} className="inventory-outline-action inline-flex items-center justify-center rounded-lg border px-3 py-2 text-sm">Manage products</Link>
          <Link to={adminPath('suppliers')} className="inventory-outline-action inline-flex items-center justify-center rounded-lg border px-3 py-2 text-sm">Suppliers & POs</Link>
          <button type="button" onClick={() => { fetchProducts(true); loadMovements(); }} disabled={isLoading || productsLoading} aria-busy={isLoading || productsLoading} className="inventory-outline-action col-span-2 inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-50 sm:col-span-1">
          <RefreshCw size={15} className={isLoading || productsLoading ? 'animate-spin' : ''} /> {isLoading || productsLoading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      <section className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${isLight ? 'border-blue-200 bg-blue-50 text-blue-950' : 'border-blue-400/20 bg-blue-400/5 text-blue-100'}`}>
        <p className="text-sm"><strong>Inventory & stock</strong> shows current quantities, availability, reductions, and stock history. Create and receive incoming stock only through <strong>Suppliers & POs</strong>; receiving a PO updates inventory and records the movement automatically.</p>
        <Link to={adminPath('suppliers')} className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold ${isLight ? 'border-blue-300' : 'border-blue-300/30'}`}>Create supplier PO</Link>
      </section>

      {(error || notice) && (
        <p role={error ? 'alert' : 'status'} className={`rounded-xl border p-3 text-sm ${error ? 'inventory-error-message' : 'inventory-success-message'}`}>
          {error || notice}
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ['Catalog products', products.length, Package],
          ['Stock tracked', trackedProducts.length, ArrowUp],
          ['Low stock (5 or less)', lowStockCount, ArrowDown],
        ].map(([label, value, Icon]) => (
          <div key={label} className={`panel flex items-center gap-4 p-5 ${isLight ? 'bg-white' : ''}`}>
            <span className="rounded-xl bg-[#C9A84C]/15 p-3 text-[#C9A84C]"><Icon size={20} /></span>
            <div>
              <p className={`text-sm ${subtleTextClass}`}>{label}</p>
              <p className={`text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{value}</p>
            </div>
          </div>
        ))}
      </section>

      <section className={`panel p-5 md:p-6 ${isLight ? 'bg-white' : ''}`}>
        <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Record stock movement</h2>
        <p className={`mt-1 text-sm ${subtleTextClass}`}>Orders deduct stock automatically. Use this form to record a manual reduction or loss; all stock increases must come from receiving a supplier PO.</p>
        <form onSubmit={handleMovement} className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <label className={`text-sm font-medium ${mutedTextClass}`}>
            Product
            <select className="input-field mt-1 w-full" value={productId} onChange={(event) => setProductId(event.target.value)} required>
              <option value="" disabled>Select product</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          </label>
          <div className={`flex items-end text-sm font-medium ${mutedTextClass}`}><span className="input-field w-full">Subtract stock only</span></div>
          <label className={`text-sm font-medium ${mutedTextClass}`}>
            Quantity
            <input className="input-field mt-1 w-full" type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
          </label>
          <label className={`text-sm font-medium ${mutedTextClass}`}>
            Reason
            <input className="input-field mt-1 w-full" maxLength="240" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Supplier delivery" />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={isSaving || !products.length} className="btn-primary w-full disabled:cursor-wait disabled:opacity-60">
              {isSaving ? 'Saving movement...' : 'Save movement'}
            </button>
          </div>
        </form>
      </section>

      <section className={`panel overflow-hidden ${isLight ? 'bg-white' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-500/15 p-4 md:p-5">
          <div>
            <h2 className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Current stock</h2>
            <p className={`mt-1 text-xs ${subtleTextClass}`}>Availability controls whether customers can order; quantity is managed through movements.</p>
          </div>
          <input className="input-field w-full sm:w-64" placeholder="Search products" value={search} onChange={(event) => { setSearch(event.target.value); setCurrentPage(1); }} />
        </div>
        <div className="hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="inventory-table-header text-xs uppercase">
              <tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">On hand</th><th className="px-4 py-3">Set exact count</th><th className="px-4 py-3">Website status</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-500/10">
              {paginatedProducts.map((product) => (
                <tr key={product.id} className="inventory-table-row">
                  <td className={`px-4 py-3 font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{product.name}<span className={`ml-2 text-xs ${subtleTextClass}`}>{product.brand}</span></td>
                  <td className={`px-4 py-3 font-bold tabular-nums ${product.stockQuantity != null && product.stockQuantity <= 5 ? (isLight ? 'text-amber-800' : 'text-amber-300') : isLight ? 'text-gray-800' : 'text-gray-200'}`}>
                    {product.stockQuantity == null ? 'Not tracked' : product.stockQuantity}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex min-w-[470px] items-center gap-2">
                      <input
                        aria-label={`New stock count for ${product.name}`}
                        className="input-field w-24"
                        type="number"
                        min="0"
                        step="1"
                        max={product.stockQuantity ?? 0}
                        disabled={product.stockQuantity == null}
                        value={stockCounts[product.id] ?? (product.stockQuantity == null ? '' : String(product.stockQuantity))}
                        onChange={(event) => setStockCounts((current) => ({ ...current, [product.id]: event.target.value }))}
                      />
                      <input
                        aria-label={`Reason for stock adjustment for ${product.name}`}
                        className="input-field min-w-40 flex-1"
                        maxLength="240"
                        placeholder="Reason"
                        value={stockReasons[product.id] || ''}
                        onChange={(event) => setStockReasons((current) => ({ ...current, [product.id]: event.target.value }))}
                      />
                      <button
                        type="button"
                        onClick={() => handleSetStock(product)}
                        disabled={savingStock === product.id}
                        className="inventory-stock-save rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        {savingStock === product.id ? 'Saving...' : 'Save count'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetStock(product, 0)}
                        disabled={savingStock === product.id || product.stockQuantity === 0}
                        className={`inventory-stock-zero rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${isLight ? 'text-red-800' : 'text-red-300'}`}
                      >
                        Set zero
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleAvailability(product)}
                      disabled={savingAvailability === product.id}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${product.inStock ? `border-green-500/40 bg-green-500/10 ${isLight ? 'text-green-800' : 'text-green-300'} hover:bg-green-500/20` : `border-red-500/40 bg-red-500/10 ${isLight ? 'text-red-800' : 'text-red-300'} hover:bg-red-500/20`}`}
                    >
                      {savingAvailability === product.id ? 'Saving...' : product.inStock ? 'Available · mark out' : 'Out of stock · mark in'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filteredProducts.length && <p className={`p-8 text-center text-sm ${subtleTextClass}`}>{products.length ? 'No products match your search.' : 'No products are loaded. Add a product or refresh the catalog.'}</p>}
        </div>
        <div className="grid gap-3 p-3 xl:hidden">
          {paginatedProducts.map((product) => (
            <article key={product.id} className={`rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#0A0A0A]/50'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className={`truncate font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{product.name}</h3>
                  <p className={`mt-1 text-xs ${subtleTextClass}`}>{product.brand}</p>
                </div>
                <p className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-bold tabular-nums ${product.stockQuantity != null && product.stockQuantity <= 5 ? (isLight ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/10 text-amber-300') : (isLight ? 'bg-gray-100 text-gray-800' : 'bg-white/5 text-gray-200')}`}>
                  {product.stockQuantity == null ? 'Not tracked' : product.stockQuantity}
                </p>
              </div>
              <div className={`mt-4 grid gap-3 border-t pt-3 sm:grid-cols-2 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                <label className={`text-xs font-medium ${mutedTextClass}`}>
                  Set exact count
                  <input
                    aria-label={`New stock count for ${product.name}`}
                    className="input-field mt-1 w-full"
                    type="number"
                    min="0"
                    max={product.stockQuantity ?? 0}
                    disabled={product.stockQuantity == null}
                    step="1"
                    value={stockCounts[product.id] ?? (product.stockQuantity == null ? '' : String(product.stockQuantity))}
                    onChange={(event) => setStockCounts((current) => ({ ...current, [product.id]: event.target.value }))}
                  />
                </label>
                <label className={`text-xs font-medium ${mutedTextClass}`}>
                  Reason
                  <input
                    aria-label={`Reason for stock adjustment for ${product.name}`}
                    className="input-field mt-1 w-full"
                    maxLength="240"
                    placeholder="Reason"
                    value={stockReasons[product.id] || ''}
                    onChange={(event) => setStockReasons((current) => ({ ...current, [product.id]: event.target.value }))}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => handleSetStock(product)}
                  disabled={savingStock === product.id}
                  className="inventory-stock-save rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {savingStock === product.id ? 'Saving...' : 'Save count'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSetStock(product, 0)}
                  disabled={savingStock === product.id || product.stockQuantity === 0}
                  className={`inventory-stock-zero rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${isLight ? 'text-red-800' : 'text-red-300'}`}
                >
                  Set zero
                </button>
                <button
                  type="button"
                  onClick={() => handleAvailability(product)}
                  disabled={savingAvailability === product.id}
                  className={`col-span-full w-full rounded-full border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    product.inStock ? `border-green-500/40 bg-green-500/10 ${isLight ? 'text-green-800' : 'text-green-300'} hover:bg-green-500/20` : `border-red-500/40 bg-red-500/10 ${isLight ? 'text-red-800' : 'text-red-300'} hover:bg-red-500/20`
                  }`}
                >
                  {savingAvailability === product.id ? 'Saving...' : product.inStock ? 'Available · mark out' : 'Out of stock · mark in'}
                </button>
              </div>
            </article>
          ))}
          {!filteredProducts.length && <p className={`p-8 text-center text-sm ${subtleTextClass}`}>{products.length ? 'No products match your search.' : 'No products are loaded. Add a product or refresh the catalog.'}</p>}
        </div>
        {filteredProducts.length > 0 && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-500/15 p-4 text-sm">
            <p className={subtleTextClass}>
              Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredProducts.length)} of {filteredProducts.length} products
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage === 1} className="inventory-outline-action rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button>
              <button type="button" onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))} disabled={currentPage === pageCount} className="inventory-outline-action rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button>
            </div>
          </footer>
        )}
      </section>

      <section className={`panel overflow-hidden ${isLight ? 'bg-white' : ''}`}>
        <div className="flex items-center justify-between border-b border-gray-500/15 p-4 md:p-5">
          <div>
            <h2 className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Stock movement history</h2>
            <p className={`mt-1 text-xs ${subtleTextClass}`}>Latest 200 movements</p>
          </div>
          <button type="button" onClick={loadMovements} className="inventory-text-action rounded px-2 py-1 text-sm">Refresh history</button>
        </div>
        <div className="hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="inventory-table-header text-xs uppercase">
              <tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Movement</th><th className="px-4 py-3">Change</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Reason / reference</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-500/10">
              {movements.map((movement) => (
                <tr key={movement.id} className="inventory-table-row">
                  <td className={`whitespace-nowrap px-4 py-3 text-xs ${subtleTextClass}`}>{new Date(movement.created_at).toLocaleString()}</td>
                  <td className={`px-4 py-3 ${isLight ? 'text-gray-900' : 'text-white'}`}>{movement.product_name || movement.product_id}</td>
                  <td className="px-4 py-3">{movementLabel[movement.movement_type] || movement.movement_type}</td>
                  <td className={`px-4 py-3 font-bold ${['add', 'return'].includes(movement.movement_type) ? (isLight ? 'text-green-800' : 'text-green-300') : (isLight ? 'text-red-800' : 'text-red-300')}`}>
                    {['add', 'return'].includes(movement.movement_type) ? '+' : '-'}{movement.quantity}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{movement.previous_quantity} → {movement.new_quantity}</td>
                  <td className={`px-4 py-3 text-xs ${subtleTextClass}`}>{movement.reason || movement.reference_id || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {isLoading && <p className={`p-6 text-center text-sm ${subtleTextClass}`}>Loading movement history...</p>}
          {!isLoading && !movements.length && <p className={`p-6 text-center text-sm ${subtleTextClass}`}>No stock movements have been recorded yet.</p>}
        </div>
        <div className="grid gap-3 p-3 xl:hidden">
          {movements.map((movement) => (
            <article key={movement.id} className={`rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#0A0A0A]/50'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={`truncate font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{movement.product_name || movement.product_id}</p>
                  <p className={`mt-1 text-xs ${subtleTextClass}`}>{new Date(movement.created_at).toLocaleString()}</p>
                </div>
                <span className={`shrink-0 text-sm font-bold ${['add', 'return'].includes(movement.movement_type) ? (isLight ? 'text-green-800' : 'text-green-300') : (isLight ? 'text-red-800' : 'text-red-300')}`}>
                  {['add', 'return'].includes(movement.movement_type) ? '+' : '-'}{movement.quantity}
                </span>
              </div>
              <dl className={`mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t pt-3 text-sm ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                <div><dt className="text-xs text-gray-500">Movement</dt><dd className="mt-1">{movementLabel[movement.movement_type] || movement.movement_type}</dd></div>
                <div><dt className="text-xs text-gray-500">Balance</dt><dd className="mt-1 tabular-nums">{movement.previous_quantity} → {movement.new_quantity}</dd></div>
                <div className="col-span-2"><dt className="text-xs text-gray-500">Reason / reference</dt><dd className={`mt-1 break-words ${subtleTextClass}`}>{movement.reason || movement.reference_id || '—'}</dd></div>
              </dl>
            </article>
          ))}
          {isLoading && <p className={`p-6 text-center text-sm ${subtleTextClass}`}>Loading movement history...</p>}
          {!isLoading && !movements.length && <p className={`p-6 text-center text-sm ${subtleTextClass}`}>No stock movements have been recorded yet.</p>}
        </div>
      </section>
    </div>
  );
}
