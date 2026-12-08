import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';

const MAX_CAMPAIGN_PRODUCTS = 6;
const MAX_VISIBLE_RESULTS = 30;

export default function CampaignProductPicker({
  products,
  selectedIds,
  onAdd,
  campaignName,
  isLight,
}) {
  const [query, setQuery] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const normalizedQuery = query.trim().toLowerCase();

  const availableProducts = useMemo(() => {
    return products
      .filter((product) => !selectedIds.includes(product.id))
      .filter((product) => {
        if (!normalizedQuery) return true;
        return [product.name, product.brand, product.category, product.id]
          .some((value) => String(value || '').toLowerCase().includes(normalizedQuery));
      });
  }, [products, selectedIds, normalizedQuery]);

  const handleAdd = async (productId) => {
    setSavingId(productId);
    setError('');
    try {
      await onAdd(productId);
    } catch (saveError) {
      console.error(`Could not add product to ${campaignName}:`, saveError);
      setError(saveError instanceof Error
        ? `Could not save this ${campaignName} selection: ${saveError.message}`
        : `Could not save this ${campaignName} selection. Please try again.`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div>
      <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
        Add from catalog ({products.length.toLocaleString()} products)
      </label>
      <div className="relative mb-4">
        <Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-gray-500'}`} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by product name, brand, category, or ID"
          aria-label={`Search products to add to ${campaignName}`}
          className={`input-field w-full pl-10 text-sm ${
            isLight
              ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white'
              : 'bg-[#0A0A0A]/50 border-white/10 text-white'
          }`}
        />
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-red-500">{error}</p>}
      {selectedIds.length >= MAX_CAMPAIGN_PRODUCTS && (
        <p className={`mb-3 text-sm ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
          Maximum of {MAX_CAMPAIGN_PRODUCTS} products reached. Remove one to add another.
        </p>
      )}
      {availableProducts.length === 0 ? (
        <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
          {normalizedQuery ? 'No matching products found.' : 'All catalog products are already selected.'}
        </p>
      ) : (
        <>
          <div className="grid max-h-[28rem] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {availableProducts.slice(0, MAX_VISIBLE_RESULTS).map((product) => (
              <div
                key={product.id}
                className={`flex min-w-0 items-center gap-3 rounded-lg border p-2 ${
                  isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-[#0A0A0A]/50'
                }`}
              >
                {product.image ? (
                  <img
                    src={product.image}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-md bg-white object-contain"
                    loading="lazy"
                  />
                ) : (
                  <div className={`h-12 w-12 shrink-0 rounded-md ${isLight ? 'bg-gray-200' : 'bg-white/10'}`} />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>
                    {product.name}
                  </p>
                  <p className={`truncate text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                    {[product.brand, product.category].filter(Boolean).join(' · ') || 'Catalog product'}
                    {' · '}Rs {Number(product.price || 0).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdd(product.id)}
                  disabled={selectedIds.length >= MAX_CAMPAIGN_PRODUCTS || savingId !== null}
                  className="flex shrink-0 items-center gap-1 rounded-lg bg-[#C9A84C]/20 px-2 py-2 text-xs font-medium text-[#C9A84C] transition-colors hover:bg-[#C9A84C]/30 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={`Add ${product.name} to ${campaignName}`}
                >
                  <Plus className="h-4 w-4" />
                  {savingId === product.id ? 'Saving' : 'Add'}
                </button>
              </div>
            ))}
          </div>
          {availableProducts.length > MAX_VISIBLE_RESULTS && (
            <p className={`mt-2 text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
              Showing {MAX_VISIBLE_RESULTS} of {availableProducts.length.toLocaleString()} matches. Refine your search to find other products.
            </p>
          )}
        </>
      )}
    </div>
  );
}
