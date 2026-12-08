import { useState, useMemo } from 'react';
import { Search, SlidersHorizontal, Grid3X3, List, X } from 'lucide-react';
import { useCatalogStore } from '@/store/catalogStore';
import { useAppStore } from '@/store/appStore';
import { useThemeStore } from '@/store/themeStore';
import ProductCard from '@/components/ProductCard';
import PageBackButton from '@/components/PageBackButton';

export default function ProductsPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const products = useCatalogStore((s) => s.products);
  const categories = useCatalogStore((s) => s.getCategories());
  const catalogSettings = useCatalogStore((s) => s.pageBuilder?.catalog || {});
  const {
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    onlyDeals,
    setOnlyDeals,
  } = useAppStore();
  const [sortBy, setSortBy] = useState('featured');
  // Navbar routes curated mode.
  // Deals should show the same “Tonight’s price drops” list as Home (not just any deal subset).
  const [curatedMode, setCuratedMode] = useState(() => {
    try {
      const v = localStorage.getItem('nightowl_curated_mode');
      if (v === 'trending' || v === 'new_arrivals') return v;
      return null;
    } catch {
      return null;
    }
  });
  const [priceRange, setPriceRange] = useState([0, 30000]);
  const [showFilters, setShowFilters] = useState(true);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [viewMode, setViewMode] = useState('grid');

  const allBrands = useMemo(() => {
    const brands = new Set(products.map((p) => p.brand));
    return Array.from(brands).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    let filtered = products;

    if (curatedMode === 'trending') {
      filtered = [...products].sort((a, b) => b.reviews - a.reviews).slice(0, 6);
    }

    if (curatedMode === 'new_arrivals') {
      filtered = [...products].slice(-4).reverse();
    }

    if (onlyDeals) {
      const viewModeDeals = (() => {
        try {
          return localStorage.getItem('nightowl_deals_view_mode');
        } catch {
          return null;
        }
      })();

      // Default behavior (preview): match HomePage “Tonight's price drops” (8 items).
      // If user clicked “View all deals”, show full deals list.
      filtered = filtered.filter((p) => p.originalPrice && p.originalPrice > p.price);
      if (viewModeDeals !== 'full') {
        filtered = filtered.slice(0, 8);
      }
    }


    if (selectedCategory) {
      filtered = filtered.filter((p) => p.category === selectedCategory);
    }

    if (selectedBrands.length > 0) {
      filtered = filtered.filter((p) => selectedBrands.includes(p.brand));
    }

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      filtered = filtered.filter((p) =>
        [p.name, p.brand, p.category, p.subcategory, p.description, ...p.tags]
          .join(' ')
          .toLowerCase()
          .includes(query)
      );
    }

    filtered = filtered.filter(
      (p) => p.price >= priceRange[0] && p.price <= priceRange[1]
    );

    switch (sortBy) {
      case 'price-low':
        filtered = [...filtered].sort((a, b) => a.price - b.price);
        break;
      case 'price-high':
        filtered = [...filtered].sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        filtered = [...filtered].sort((a, b) => b.rating - a.rating);
        break;
      case 'reviews':
        filtered = [...filtered].sort((a, b) => b.reviews - a.reviews);
        break;
    }

    return filtered;
  }, [products, selectedCategory, selectedBrands, priceRange, searchQuery, sortBy, onlyDeals]);

  const toggleBrand = (brand) => {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const activeFiltersCount =
    (selectedCategory ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0) +
    (onlyDeals ? 1 : 0) +
    selectedBrands.length +
    (priceRange[0] > 0 || priceRange[1] < 30000 ? 1 : 0) +
    (curatedMode ? 1 : 0);
  const catalogFiltersEnabled = catalogSettings.showFilters !== false;

  return (
    <div className={`mx-auto w-full max-w-[1600px] px-3 py-5 sm:px-5 lg:px-8 lg:py-8 ${
      isLight ? 'text-gray-900 bg-gray-50' : 'text-night-100 bg-[#0A0A0A]'
    }`}>
      <PageBackButton to="home" label="Back to Jhyaap Station" className="mb-4" />
      {/* Header */}
      <section className={`mb-5 rounded-2xl border p-4 shadow-sm sm:p-5 lg:mb-7 lg:p-6 ${
        isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#141414]'
      }`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-primary md:text-xs">Store catalog</p>
            <h1 className={`mt-1 text-2xl font-bold sm:text-3xl lg:text-4xl ${isLight ? 'text-gray-900' : 'text-white'}`}>
              {curatedMode === 'trending'
                ? 'Trending Products'
                : curatedMode === 'new_arrivals'
                ? 'New Arrivals'
                : onlyDeals
                ? 'Deals & price drops'
                : selectedCategory
                ? categories.find((c) => c.id === selectedCategory)?.name || 'Products'
                : searchQuery
                ? `"${searchQuery}"`
                : catalogSettings.title || 'All bottles'}
            </h1>
            <p className={`mt-1 text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
              {catalogSettings.description && !searchQuery && !selectedCategory && !onlyDeals
                ? catalogSettings.description
                : `${filteredProducts.length} ${filteredProducts.length === 1 ? 'item' : 'items'} to browse`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort products"
            className="input-field min-h-11 py-2 text-sm"
          >
            <option value="featured">Featured</option>
            <option value="price-low">Price: Low to High</option>
            <option value="price-high">Price: High to Low</option>
            <option value="rating">Top Rated</option>
            <option value="reviews">Most Reviewed</option>
          </select>

          {/* View toggle */}
          <div className={`flex rounded-lg border p-0.5 md:p-1 ${
            isLight 
              ? 'bg-gray-100 border-gray-200' 
              : 'bg-[#0D0908] border-white/10'
          }`}>
            <button
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`p-1.5 md:p-2 rounded-md transition-all ${
                viewMode === 'grid' ? 'bg-[#C9A84C] text-black' : isLight ? 'text-gray-500 hover:text-gray-900' : 'text-[#888888] hover:text-white'
              }`}
            >
              <Grid3X3 className="w-3 h-3 md:w-4 md:h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`p-1.5 md:p-2 rounded-md transition-all ${
                viewMode === 'list' ? 'bg-[#C9A84C] text-black' : isLight ? 'text-gray-500 hover:text-gray-900' : 'text-[#888888] hover:text-white'
              }`}
            >
              <List className="w-3 h-3 md:w-4 md:h-4" />
            </button>
          </div>

          {/* Filter toggle */}
          {catalogFiltersEnabled && <button
            onClick={() => {
              if (window.innerWidth < 1024) {
                setShowMobileFilters(true);
              } else {
                setShowFilters(!showFilters);
              }
            }}
            className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-all ${
              showFilters || activeFiltersCount > 0
                ? 'bg-[#C9A84C]/10 text-[#C9A84C] border-[#C9A84C]/40'
                : isLight 
                  ? 'bg-gray-100 text-gray-600 border-gray-200 hover:text-gray-900' 
                  : 'bg-[#0D0908] text-[#DDDDDD] border-white/10 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3 md:w-4 md:h-4" />
            Filters
            {activeFiltersCount > 0 && (
              <span className="flex h-4 w-4 md:h-5 md:w-5 items-center justify-center rounded-full bg-[#C9A84C] text-[10px] md:text-xs font-bold text-black">
                {activeFiltersCount}
              </span>
            )}
          </button>}
          </div>

          <div className={`relative mt-4 rounded-xl border p-1.5 sm:mt-5 ${
            isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'
          }`}>
            <Search className={`absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-gray-500'}`} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bottles, brands, or categories"
              aria-label="Search products"
              className="input-field min-h-12 w-full rounded-lg border-0 bg-transparent pl-12 pr-4 text-sm focus:ring-0"
            />
          </div>
        </div>
      </section>

      {/* Active filters */}
      {activeFiltersCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 md:gap-2 mb-3 md:mb-4">
          {curatedMode && (
            <span className="inline-flex items-center gap-1 px-2 md:px-3 py-0.5 md:py-1 bg-[#C9A84C]/10 text-[#C9A84C] text-[10px] md:text-xs rounded-full border border-[#C9A84C]/30">
              {curatedMode === 'trending' ? 'Trending' : 'New Arrivals'}
              <button
                onClick={() => {
                  setCuratedMode(null);
                  try {
                    localStorage.removeItem('nightowl_curated_mode');
                  } catch {
                    // ignore
                  }
                }}
                className="hover:text-white"
              >
                <X className="w-2.5 h-2.5 md:w-3 md:h-3" />
              </button>
            </span>
          )}
          {!curatedMode && onlyDeals && (
            <span className="inline-flex items-center gap-1 px-2 md:px-3 py-0.5 md:py-1 bg-[#C9A84C]/10 text-[#C9A84C] text-[10px] md:text-xs rounded-full border border-[#C9A84C]/30">
              Deals Only
              <button onClick={() => setOnlyDeals(false)} className="hover:text-white">
                <X className="w-2.5 h-2.5 md:w-3 md:h-3" />
              </button>
            </span>
          )}
          {searchQuery.trim() && (
            <span className="inline-flex items-center gap-1 px-2 md:px-3 py-0.5 md:py-1 bg-[#C9A84C]/10 text-[#C9A84C] text-[10px] md:text-xs rounded-full border border-[#C9A84C]/30">
              Search: {searchQuery}
              <button onClick={() => setSearchQuery('')} className="hover:text-white">
                <X className="w-2.5 h-2.5 md:w-3 md:h-3" />
              </button>
            </span>
          )}
          {selectedCategory && (
            <span className="inline-flex items-center gap-1 px-2 md:px-3 py-0.5 md:py-1 bg-[#C9A84C]/10 text-[#C9A84C] text-[10px] md:text-xs rounded-full border border-[#C9A84C]/30">
              {categories.find((c) => c.id === selectedCategory)?.name}
              <button onClick={() => setSelectedCategory(null)} className="hover:text-white">
                <X className="w-2.5 h-2.5 md:w-3 md:h-3" />
              </button>
            </span>
          )}
          {selectedBrands.map((brand) => (
            <span
              key={brand}
              className={`inline-flex items-center gap-1 px-2 md:px-3 py-0.5 md:py-1 text-[10px] md:text-xs rounded-full border ${
                isLight 
                  ? 'bg-gray-200 text-gray-700 border-gray-300' 
                  : 'bg-[#1A1A1A] text-[#DDDDDD] border-white/10'
              }`}
            >
              {brand}
              <button onClick={() => toggleBrand(brand)} className="hover:text-gray-900">
                <X className="w-2.5 h-2.5 md:w-3 md:h-3" />
              </button>
            </span>
          ))}
          <button
            onClick={() => {
              setSelectedCategory(null);
              setSearchQuery('');
              setSelectedBrands([]);
              setPriceRange([0, 30000]);
              setOnlyDeals(false);
            }}
            className="text-[10px] md:text-xs text-[#C9A84C] hover:text-white transition-colors"
          >
            Clear all
          </button>
        </div>
      )}

      <div className="flex items-start gap-5 xl:gap-7">
        {/* Sidebar Filters */}
        {showFilters && catalogFiltersEnabled && (
          <aside className={`sticky top-36 hidden w-64 flex-shrink-0 self-start rounded-2xl border p-5 lg:block xl:w-72 ${
            isLight 
              ? 'bg-white border-gray-200' 
              : 'bg-night-900/70 border-white/10'
          }`}>
            <FilterOptions
              categories={categories}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              allBrands={allBrands}
              selectedBrands={selectedBrands}
              toggleBrand={toggleBrand}
              priceRange={priceRange}
              setPriceRange={setPriceRange}
              isLight={isLight}
            />
          </aside>
        )}

        {/* Product Grid */}
        <div className="min-w-0 flex-1">
          <div className={`mb-4 flex items-center justify-between border-b pb-3 text-sm ${
            isLight ? 'border-gray-200 text-gray-600' : 'border-white/10 text-gray-400'
          }`}>
            <span>{filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}</span>
            {selectedCategory && (
              <button onClick={() => setSelectedCategory(null)} className="font-semibold text-gold-primary hover:underline">
                Clear category
              </button>
            )}
          </div>
          {filteredProducts.length === 0 ? (
            <div className={`rounded-2xl border py-16 text-center ${
              isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#141414]'
            }`}>
              <p className={`text-sm md:text-lg ${isLight ? 'text-gray-700' : 'text-[#DDDDDD]'}`}>No products found</p>
              <p className={`text-xs md:text-sm mt-2 ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Try adjusting your filters or search terms</p>
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4' : 'space-y-3'}>
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} viewMode={viewMode} />
              ))}
            </div>
          )}
        </div>
      </div>

      {showMobileFilters && catalogFiltersEnabled && (
        <div className="fixed inset-0 z-[1100] lg:hidden">
          <button
            type="button"
            aria-label="Close filters"
            onClick={() => setShowMobileFilters(false)}
            className="absolute inset-0 h-full w-full bg-black/60"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filters-title"
            className={`absolute inset-y-0 right-0 flex w-full max-w-sm flex-col overflow-y-auto border-l p-5 shadow-2xl ${
              isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#111111]'
            }`}
          >
            <div className={`mb-5 flex items-center justify-between border-b pb-4 ${
              isLight ? 'border-gray-200' : 'border-white/10'
            }`}>
              <h2 id="mobile-filters-title" className={`text-lg font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                Filters
              </h2>
              <button
                type="button"
                onClick={() => setShowMobileFilters(false)}
                aria-label="Close filters"
                className={`rounded-lg p-2 ${isLight ? 'text-gray-500 hover:bg-gray-100' : 'text-gray-300 hover:bg-white/10'}`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <FilterOptions
              categories={categories}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              allBrands={allBrands}
              selectedBrands={selectedBrands}
              toggleBrand={toggleBrand}
              priceRange={priceRange}
              setPriceRange={setPriceRange}
              isLight={isLight}
            />
            <button
              type="button"
              onClick={() => setShowMobileFilters(false)}
              className="mt-6 min-h-12 w-full rounded-xl bg-gold-primary px-4 py-3 text-sm font-bold text-black hover:bg-[#e6c86a]"
            >
              Show {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

function FilterOptions({
  categories,
  selectedCategory,
  setSelectedCategory,
  allBrands,
  selectedBrands,
  toggleBrand,
  priceRange,
  setPriceRange,
  isLight,
}) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Categories</h3>
        <div className="space-y-1">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`w-full rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
              !selectedCategory
                ? 'border border-gold-primary/30 bg-gold-primary/10 font-semibold text-gold-primary'
                : isLight ? 'text-gray-600 hover:bg-gray-100' : 'text-gray-300 hover:bg-white/[0.06]'
            }`}
          >
            All categories
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`w-full rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                selectedCategory === category.id
                  ? 'border border-gold-primary/30 bg-gold-primary/10 font-semibold text-gold-primary'
                  : isLight ? 'text-gray-600 hover:bg-gray-100' : 'text-gray-300 hover:bg-white/[0.06]'
              }`}
            >
              <span>{category.name}</span>
              <span className={`float-right text-xs ${isLight ? 'text-gray-400' : 'text-gray-500'}`}>{category.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Brands</h3>
        <div className="max-h-52 space-y-1 overflow-y-auto">
          {allBrands.map((brand) => (
            <label
              key={brand}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 transition-colors ${
                isLight ? 'hover:bg-gray-100' : 'hover:bg-white/[0.06]'
              }`}
            >
              <input
                type="checkbox"
                checked={selectedBrands.includes(brand)}
                onChange={() => toggleBrand(brand)}
                className="h-4 w-4 rounded accent-[#C9A84C]"
              />
              <span className={`text-sm ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>{brand}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Maximum price</h3>
        <div className="px-1">
          <input
            type="range"
            min="0"
            max="30000"
            step="500"
            value={priceRange[1]}
            onChange={(event) => setPriceRange([0, Number.parseInt(event.target.value, 10)])}
            aria-label="Maximum price"
            className="w-full accent-[#C9A84C]"
          />
          <div className={`mt-2 flex justify-between text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
            <span>Rs 0</span>
            <span>Rs {priceRange[1].toLocaleString()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
