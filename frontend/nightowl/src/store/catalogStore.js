import { create } from 'zustand';
import { buildCategories } from '@/lib/catalogUtils';
import { fetchAppConfig } from '@/lib/appConfigAPI';

import { BACKEND_API_URL as API_ROOT } from '@/lib/backendBaseUrl';
const API_PRODUCTS_URL = API_ROOT + '/api/v1/products';
const API_BANNERS_URL = API_ROOT + '/api/v1/banners';
const API_PAGE_BUILDER_URL = API_ROOT + '/api/v1/page-builder';
const API_CATEGORIES_URL = API_ROOT + '/api/v1/categories';
let productsRequest = null;

const adminHeaders = () => {
  const token = localStorage.getItem('nightowl_admin_token');
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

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
  trendingProductIds: [],
  flashSaleProductIds: [],
  trendingCustomProducts: [],
  flashSaleCustomProducts: [],
  pageBuilder: null,

  fetchCampaigns: async () => {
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
      });
    } catch (error) {
      console.error('Campaign data could not be loaded from Supabase:', error);
    }
  },

  fetchPageBuilder: async () => {
    try {
      const response = await fetch(API_PAGE_BUILDER_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error('Page builder API unavailable');
      set({ pageBuilder: await response.json() });
    } catch (error) {
      console.error('Page builder settings could not be loaded:', error);
    }
  },

  fetchBanners: async () => {
    try {
      const response = await fetch(`${API_BANNERS_URL}?is_active=true`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Banner API unavailable');
      const banners = (await response.json()).map(normalizeBanner);
      set({ banners });
    } catch (error) {
      console.error('Banners could not be loaded from the backend:', error);
    }
  },

  fetchCategories: async () => {
    try {
      const response = await fetch(`${API_CATEGORIES_URL}?is_active=true`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Category API unavailable');
      set({ customCategories: await response.json() });
    } catch (error) {
      console.error('Categories could not be loaded from Supabase:', error);
    }
  },

  fetchProducts: async ({ background = false } = {}) => {
    if (!background) set({ isLoading: true });
    if (productsRequest) return productsRequest;

    productsRequest = (async () => {
      try {
        const response = await fetch(API_PRODUCTS_URL, { cache: 'no-store' });
        if (!response.ok) throw new Error('Product API unavailable');
        set({ products: await response.json(), isLoading: false });
      } catch (error) {
        console.error('Products could not be loaded from Supabase:', error);
        set({ isLoading: false });
      }
    })();

    try {
      await productsRequest;
    } finally {
      productsRequest = null;
    }
  },

  addProduct: async (input) => {
    const response = await fetch(API_PRODUCTS_URL, { method: 'POST', headers: adminHeaders(), body: JSON.stringify(input) });
    if (!response.ok) throw new Error('Could not save product to Supabase.');
    const saved = await response.json();
    set((state) => ({ products: [...state.products, saved] }));
    return saved;
  },

  updateProduct: async (id, updates) => {
    const existing = get().products.find((product) => product.id === id);
    if (!existing) return;
    const response = await fetch(`${API_PRODUCTS_URL}/${id}`, { method: 'PUT', headers: adminHeaders(), body: JSON.stringify({ ...existing, ...updates }) });
    if (!response.ok) throw new Error('Could not update product in Supabase.');
    const saved = await response.json();
    set((state) => ({ products: state.products.map((product) => product.id === id ? saved : product) }));
  },

  deleteProduct: async (id) => {
    const response = await fetch(`${API_PRODUCTS_URL}/${id}`, { method: 'DELETE', headers: adminHeaders() });
    if (!response.ok) throw new Error('Could not remove product from Supabase.');
    set((state) => ({ products: state.products.filter((product) => product.id !== id) }));
  },

  addCategory: async (category) => {
    const response = await fetch(API_CATEGORIES_URL, { method: 'POST', headers: adminHeaders(), body: JSON.stringify(category) });
    if (!response.ok) throw new Error('Could not save category to Supabase.');
    const saved = await response.json();
    set((state) => ({ customCategories: [...state.customCategories, saved] }));
    return saved;
  },

  updateCategory: async (id, updates) => {
    const response = await fetch(`${API_CATEGORIES_URL}/${id}`, { method: 'PUT', headers: adminHeaders(), body: JSON.stringify(updates) });
    if (!response.ok) throw new Error('Could not update category in Supabase.');
    const saved = await response.json();
    set((state) => ({ customCategories: state.customCategories.map((category) => category.id === id ? saved : category) }));
  },

  deleteCategory: async (id) => {
    const response = await fetch(`${API_CATEGORIES_URL}/${id}`, { method: 'DELETE', headers: adminHeaders() });
    if (!response.ok) throw new Error('Could not delete category from Supabase.');
    set((state) => ({ customCategories: state.customCategories.filter((category) => category.id !== id) }));
  },

  addBanner: async (input) => {
    const response = await fetch(API_BANNERS_URL, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({
        title: input.title, subtitle: input.subtitle, image_url: input.image_url || input.image,
        cta_text: input.cta_text || input.cta, cta_link: input.cta_link || input.link,
        tag: input.tag, is_active: input.is_active ?? true, display_order: input.display_order ?? 0,
      }),
    });
    if (!response.ok) throw new Error('Could not save banner to Supabase.');
    const saved = normalizeBanner(await response.json());
    set((state) => ({ banners: [...state.banners, saved] }));
    return saved;
  },

  updateBanner: async (id, updates) => {
    const response = await fetch(`${API_BANNERS_URL}/${id}`, {
      method: 'PUT', headers: adminHeaders(),
      body: JSON.stringify({
        ...updates,
        image_url: updates.image_url || updates.image,
        cta_text: updates.cta_text || updates.cta,
        cta_link: updates.cta_link || updates.link,
      }),
    });
    if (!response.ok) throw new Error('Could not update banner in Supabase.');
    const saved = normalizeBanner(await response.json());
    set((state) => ({ banners: state.banners.map((banner) => banner.id === id ? saved : banner) }));
  },

  deleteBanner: async (id) => {
    const response = await fetch(`${API_BANNERS_URL}/${id}`, { method: 'DELETE', headers: adminHeaders() });
    if (!response.ok) throw new Error('Could not delete banner from Supabase.');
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

  setTrendingProducts: (ids) => {
    set({ trendingProductIds: ids });
  },

  setFlashSaleProducts: (ids) => {
    set({ flashSaleProductIds: ids });
  },

  getTrendingProducts: () => {
    const { products, trendingProductIds } = get();
    const selected = products.filter((product) => trendingProductIds.includes(product.id));
    return [...selected, ...get().trendingCustomProducts.filter((product) => trendingProductIds.includes(product.id))];
  },

  getFlashSaleProducts: () => {
    const { products, flashSaleProductIds } = get();
    const selected = products.filter((product) => flashSaleProductIds.includes(product.id));
    return [...selected, ...get().flashSaleCustomProducts.filter((product) => flashSaleProductIds.includes(product.id))];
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
