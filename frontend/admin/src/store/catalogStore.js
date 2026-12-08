import {
    buildCategories,
    slugify,
} from '@/lib/catalogUtils';
// Type imports removed - these are JSDoc type definitions only, not actual exports
import { create } from 'zustand';
import { fetchAppConfig, saveAppConfig } from '@/lib/appConfigAPI';
import { BACKEND_API_URL as API_ROOT, fetchWithTimeout } from '@/lib/backendBaseUrl';

const API_PRODUCTS_URL = API_ROOT + '/api/v1/products';
const API_BANNERS_URL = API_ROOT + '/api/v1/banners';
const API_CATEGORIES_URL = API_ROOT + '/api/v1/categories';
let productsRequest = null;
let bannersRequest = null;
let categoriesRequest = null;
let campaignsRequest = null;
const adminHeaders = () => {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('nightowl_admin_token') : null;
  return token ? { Authorization: 'Bearer ' + token } : {};
};

async function readResponse(response, fallbackMessage) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.detail || body.message || fallbackMessage);
  }
  return body;
}

function normalizeBanner(banner) {
  return {
    id: banner.id,
    title: banner.title,
    subtitle: banner.subtitle || '',
    image: banner.image_url || banner.image || '',
    cta: banner.cta_text || banner.cta || 'Shop Now',
    link: banner.cta_link || banner.link || '/products',
    tag: banner.tag || '',
  };
}

export const useCatalogStore = create((set, get) => ({
  products: [],
  customCategories: [],
  banners: [],
  isLoading: false,
  productsLoaded: false,
  bannersLoaded: false,
  categoriesLoaded: false,
  campaignsLoaded: false,
  trendingProductIds: [],
  flashSaleProductIds: [],
  trendingCustomProducts: [],
  flashSaleCustomProducts: [],

  fetchCampaigns: async (force = false) => {
    if (!force && get().campaignsLoaded) return;
    if (campaignsRequest) return campaignsRequest;
    campaignsRequest = (async () => {
      try {
        const [trending, flashSale] = await Promise.all([
          fetchAppConfig('trending_products'),
          fetchAppConfig('flash_sale_products'),
        ]);
        set({
          trendingProductIds: Array.isArray(trending.ids) ? trending.ids : [],
          trendingCustomProducts: Array.isArray(trending.products) ? trending.products : [],
          flashSaleProductIds: Array.isArray(flashSale.ids) ? flashSale.ids : [],
          flashSaleCustomProducts: Array.isArray(flashSale.products) ? flashSale.products : [],
          campaignsLoaded: true,
        });
      } catch (error) {
        console.error('Campaign data could not be loaded from Supabase:', error);
        set({ campaignsLoaded: false });
      } finally {
        campaignsRequest = null;
      }
    })();
    return campaignsRequest;
  },

  fetchBanners: async (force = false) => {
    if (!force && get().bannersLoaded) return;
    if (bannersRequest) return bannersRequest;
    bannersRequest = (async () => {
      try {
        const response = await fetchWithTimeout(`${API_BANNERS_URL}?is_active=true`);
        const banners = (await readResponse(response, 'Could not load banners.')).map(normalizeBanner);
        set({ banners, bannersLoaded: true });
      } catch (error) {
        console.error('Banners could not be loaded from the backend:', error);
        set({ banners: [], bannersLoaded: false });
      } finally {
        bannersRequest = null;
      }
    })();
    return bannersRequest;
  },

  fetchCategories: async (force = false) => {
    if (!force && get().categoriesLoaded) return get().customCategories;
    if (categoriesRequest) return categoriesRequest;
    categoriesRequest = (async () => {
      try {
        const response = await fetchWithTimeout(`${API_CATEGORIES_URL}?is_active=true`);
        const categories = await readResponse(response, 'Could not load categories.');
        if (!Array.isArray(categories)) throw new Error('The backend returned an invalid category list.');
        set({ customCategories: categories, categoriesLoaded: true });
        return categories;
      } finally {
        categoriesRequest = null;
      }
    })();
    return categoriesRequest;
  },

  fetchProducts: async (force = false) => {
    if (productsRequest) return productsRequest;
    if (!force && get().productsLoaded) return;
    set({ isLoading: true });

    productsRequest = (async () => {
    try {
      const response = await fetchWithTimeout(API_PRODUCTS_URL);
      if (!response.ok) throw new Error('API server unavailable');
      const products = await response.json();
      set({ products, productsLoaded: true });
    } catch (e) {
      console.error('Products could not be loaded from the backend:', e);
      set({ products: [], productsLoaded: false });
    } finally {
      set({ isLoading: false });
      productsRequest = null;
    }
    })();
    return productsRequest;
  },

  addProduct: async (input) => {
    const id = input.id ?? `p_${slugify(input.name)}_${Date.now().toString(36)}`;
    const product = { ...input, id };
    const response = await fetchWithTimeout(API_PRODUCTS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify(product),
    });
    const saved = await readResponse(response, 'Could not create product in the backend.');
    set((state) => {
      const products = [...state.products.filter((item) => item.id !== saved.id), saved];
      return { products };
    });
    return saved;
  },

  updateProduct: async (id, updates) => {
    const existing = get().products.find((product) => product.id === id);
    if (!existing) throw new Error('Product could not be found in the current catalog. Refresh and try again.');
    const response = await fetchWithTimeout(`${API_PRODUCTS_URL}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify(updates),
    });
    const saved = await readResponse(response, 'Could not update product in the backend.');
    set((state) => {
      const products = state.products.map((product) => (product.id === id ? saved : product));
      return { products };
    });
    return saved;
  },

  deleteProduct: async (id) => {
    const response = await fetchWithTimeout(`${API_PRODUCTS_URL}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    await readResponse(response, 'Could not delete product from the backend.');
    set((state) => {
      const products = state.products.filter((product) => product.id !== id);
      return { products };
    });
  },

  addCategory: async (category) => {
    const response = await fetchWithTimeout(API_CATEGORIES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({
        id: category.id,
        name: category.name,
        is_active: true,
        display_order: get().customCategories.length,
      }),
    });
    const saved = await readResponse(response, 'Could not create category in the backend.');
    set((state) => ({ customCategories: [...state.customCategories, saved] }));
    return saved;
  },

  deleteCategory: async (id) => {
    const response = await fetchWithTimeout(`${API_CATEGORIES_URL}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    await readResponse(response, 'Could not delete category from the backend.');
    set((state) => ({
      customCategories: state.customCategories.filter((category) => category.id !== id),
    }));
  },

  addBanner: async (input) => {
    const response = await fetchWithTimeout(API_BANNERS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({
        title: input.title,
        subtitle: input.subtitle,
        image_url: input.image,
        cta_text: input.cta,
        cta_link: input.link,
        tag: input.tag,
        is_active: true,
        display_order: get().banners.length,
      }),
    }).then(async (response) => {
      return normalizeBanner(await readResponse(response, 'Could not create banner in the backend.'));
    });
    const banner = await response;
    set((state) => ({ banners: [...state.banners, banner] }));
    return banner;
  },

  updateBanner: async (id, updates) => {
    const existing = get().banners.find((banner) => banner.id === id);
    if (!existing) throw new Error('Banner could not be found. Refresh and try again.');
    const response = await fetchWithTimeout(`${API_BANNERS_URL}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({
        title: updates.title ?? existing.title,
        subtitle: updates.subtitle ?? existing.subtitle,
        image_url: updates.image ?? existing.image,
        cta_text: updates.cta ?? existing.cta,
        cta_link: updates.link ?? existing.link,
        tag: updates.tag ?? existing.tag,
      }),
    });
    const saved = normalizeBanner(await readResponse(response, 'Could not update banner in the backend.'));
    set((state) => ({
      banners: state.banners.map((banner) => (banner.id === id ? saved : banner)),
    }));
    return saved;
  },

  deleteBanner: async (id) => {
    const response = await fetchWithTimeout(`${API_BANNERS_URL}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    await readResponse(response, 'Could not delete banner from the backend.');
    set((state) => ({ banners: state.banners.filter((banner) => banner.id !== id) }));
  },

  getCategories: () => buildCategories(get().products, get().customCategories),

  getProductById: (id) => get().products.find((p) => p.id === id),

  searchProducts: (query) => {
    const q = query.toLowerCase();
    return get().products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)),
    );
  },

  setTrendingProducts: async (ids, products = get().trendingCustomProducts) => {
    await saveAppConfig('trending_products', { ids, products });
    set({ trendingProductIds: ids, trendingCustomProducts: products });
  },

  setFlashSaleProducts: async (ids, products = get().flashSaleCustomProducts) => {
    await saveAppConfig('flash_sale_products', { ids, products });
    set({ flashSaleProductIds: ids, flashSaleCustomProducts: products });
  },

  getTrendingProducts: () => {
    const { products, trendingProductIds } = get();
    if (trendingProductIds.length === 0) {
      return [...products].sort((a, b) => b.reviews - a.reviews).slice(0, 6);
    }
    return products.filter(p => trendingProductIds.includes(p.id));
  },

  getFlashSaleProducts: () => {
    const { products, flashSaleProductIds } = get();
    if (flashSaleProductIds.length === 0) {
      return products.filter(p => p.badge).slice(0, 6);
    }
    return products.filter(p => flashSaleProductIds.includes(p.id));
  },
}));

export function useCategories() {
  return useCatalogStore((s) => buildCategories(s.products, s.customCategories));
}

export function getFeaturedProducts(products) {
  return products.filter((p) => p.badge).slice(0, 8);
}

export function getTrendingProducts(products) {
  return [...products].sort((a, b) => b.reviews - a.reviews).slice(0, 6);
}
