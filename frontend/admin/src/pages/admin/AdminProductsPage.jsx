import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminPath } from '@/lib/adminRoutes';
import { Search, Pencil, Trash2, Plus } from 'lucide-react';
import { useCatalogStore } from '@/store/catalogStore';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { showActionFeedback } from '../../../../../shared/actionFeedback.js';

export default function AdminProductsPage() {
  const products = useCatalogStore((s) => s.products);
  const deleteProduct = useCatalogStore((s) => s.deleteProduct);
  const categories = useCatalogStore((s) => s.getCategories());
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const pageSize = 50;
  const { theme } = useThemeStore();
  const isLight = theme === 'light';

  const filtered = useMemo(() => {
    let list = products;
    if (categoryFilter) list = list.filter((p) => p.category === categoryFilter);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q),
      );
    }
    return list;
  }, [products, query, categoryFilter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleProducts = filtered.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);

  const handleDelete = async (id, name) => {
    if (window.confirm(`Delete "${name}"? This cannot be undone.`)) {
      setError('');
      setDeletingId(id);
      try {
        await deleteProduct(id);
        showActionFeedback('Product deleted successfully.');
      } catch (deleteError) {
        setError(deleteError.message || 'Could not delete product.');
      } finally {
        setDeletingId('');
      }
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 md:space-y-8 animate-fade-in">
      <AdminBackButton />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#C9A84C]">
            Catalog management
          </p>
          <h1 className={`font-display text-2xl font-bold tracking-tight md:text-3xl ${isLight ? 'text-gray-900' : 'text-white'}`}>
            Products
          </h1>
          <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
            {products.length} catalog products · manage stock separately in Inventory
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`rounded-xl border px-4 py-2 ${
            isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-white/[0.03]'
          }`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
              Categories
            </p>
            <p className={`mt-0.5 text-lg font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
              {categories.length}
            </p>
          </div>
          <Link
            to={adminPath('products/new')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C9A84C] px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-[#E5B860]"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </Link>
        </div>
      </header>

      <section className={`panel space-y-4 p-4 md:p-5 ${
        isLight ? 'bg-white' : 'bg-[#151515]'
      }`} aria-label="Filter products">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
              isLight ? 'text-gray-400' : 'text-gray-500'
            }`} />
            <input
              className={`input-field min-h-11 w-full rounded-xl pl-10 text-sm focus:border-[#C9A84C]/60 focus:ring-2 focus:ring-[#C9A84C]/20 ${
                isLight ? 'bg-gray-50 border-gray-200' : 'bg-black/20 border-white/10'
              }`}
              placeholder="Search name, brand, ID..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Search products by name, brand, or ID"
            />
          </div>
          <select
            className={`input-field min-h-11 w-full rounded-xl text-sm focus:border-[#C9A84C]/60 focus:ring-2 focus:ring-[#C9A84C]/20 sm:w-auto ${
              isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#1A1A1A] border-white/10'
            }`}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter products by category"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
        </div>
        <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`} aria-live="polite">
          {filtered.length} {filtered.length === 1 ? 'product' : 'products'} found
        </p>
      </section>

      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}

      <div className={`panel overflow-hidden border ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#151515] border-white/10'
      }`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className={`text-[10px] md:text-xs uppercase tracking-wider ${
              isLight ? 'bg-gray-50 text-gray-600' : 'bg-white/[0.03] text-gray-400'
            }`}>
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold md:px-6">Product</th>
                <th scope="col" className="px-4 py-3 font-semibold md:px-6">Category</th>
                <th scope="col" className="px-4 py-3 font-semibold md:px-6">Price</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold md:px-6">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-gray-200' : 'divide-white/5'}`}>
              {visibleProducts.map((product) => (
                <tr key={product.id} className={`group ${
                  isLight ? 'hover:bg-gray-50' : 'hover:bg-white/[0.05]'
                }`}>
                  <td className="px-4 py-3 md:px-6 md:py-4">
                    <div className="flex items-center gap-2 md:gap-4">
                      <img
                        src={product.image}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className={`h-10 w-10 rounded-xl object-cover md:h-12 md:w-12 ${
                          isLight ? 'bg-gray-200' : 'bg-[#1A1A1A]'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className={`truncate text-[10px] md:text-sm font-semibold ${
                          isLight ? 'text-gray-900' : 'text-white'
                        }`}>{product.name}</p>
                        <p className={`text-[10px] md:text-xs ${
                          isLight ? 'text-gray-500' : 'text-[#888888]'
                        }`}>{product.brand}</p>
                      </div>
                    </div>
                  </td>
                  <td className={`px-4 py-3 capitalize text-xs font-medium md:px-6 md:py-4 md:text-sm ${
                    isLight ? 'text-gray-600' : 'text-[#888888]'
                  }`}>{product.category}</td>
                  <td className={`px-4 py-3 text-xs font-bold md:px-6 md:py-4 md:text-sm ${
                    isLight ? 'text-gray-900' : 'text-white'
                  }`}>Rs {product.price.toLocaleString()}</td>
                  <td className="px-4 py-3 md:px-6 md:py-4">
                    <div className="flex justify-end gap-1 md:gap-2">
                      <Link
                        to={adminPath(`products/${product.id}/edit`)}
                        className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl transition-colors ${
                          isLight 
                            ? 'text-gray-500 hover:bg-gray-100 hover:text-[#C9A84C]'
                            : 'text-gray-400 hover:bg-white/5 hover:text-[#C9A84C]'
                        }`}
                        aria-label={`Edit ${product.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Link>
                      <button
                        onClick={() => handleDelete(product.id, product.name)}
                        disabled={deletingId === product.id}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl text-gray-400 transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                        aria-label={`Delete ${product.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <p className={`relative px-6 py-16 text-center text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
            No products match your filters
          </p>
        )}
        {filtered.length > 0 && (
          <div className={`flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 ${
            isLight ? 'border-gray-200' : 'border-white/10'
          }`}>
            <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
              Showing {(visiblePage - 1) * pageSize + 1}–{Math.min(visiblePage * pageSize, filtered.length)} of {filtered.length} products
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={visiblePage === 1}
                className={`min-h-10 rounded-lg border px-3 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  isLight ? 'border-gray-300 text-gray-700 hover:border-[#C9A84C] hover:text-[#C9A84C]' : 'border-white/10 text-gray-200 hover:border-[#C9A84C]/50 hover:text-[#C9A84C]'
                }`}
              >
                Previous
              </button>
              <span className={`text-xs tabular-nums ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                Page {visiblePage} of {pageCount}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                disabled={visiblePage === pageCount}
                className={`min-h-10 rounded-lg border px-3 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  isLight ? 'border-gray-300 text-gray-700 hover:border-[#C9A84C] hover:text-[#C9A84C]' : 'border-white/10 text-gray-200 hover:border-[#C9A84C]/50 hover:text-[#C9A84C]'
                }`}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
