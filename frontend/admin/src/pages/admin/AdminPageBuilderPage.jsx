import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, ExternalLink, Globe, Monitor, Plus, RotateCcw, Save, Smartphone, Tablet, Trash2, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { useCatalogStore } from '@/store/catalogStore';
import { adminPath } from '@/lib/adminRoutes';
import { uploadProductImage } from '@/lib/backendAPI';
import { sessionManager } from '@/lib/sessionManager';
import { BACKEND_API_URL as API_BASE, fetchWithTimeout } from '@/lib/backendBaseUrl';

const DRAFT_KEY = 'jhyaap_website_builder_draft_v1';
const PAGE_COPY_DEFAULTS = {
  cart: {
    title: 'Your Cart',
    emptyTitle: 'Your Bag is Empty',
    emptyMessage: 'Items you add to your bag will appear here. Start exploring our premium collection.',
    browseButtonText: 'Explore Collection',
    checkoutButtonText: 'Proceed to Checkout',
    assuranceText: 'Secure checkout',
    showSteps: true,
    showAssurance: true,
  },
  checkout: {
    title: 'Secure, simple checkout',
    description: 'From cart to delivery — simple, secure, and rewarding.',
    emptyMessage: 'Your cart is empty.',
    placeOrderText: 'Place order',
    paymentNotice: 'Payment is verified by the store before processing.',
    showProgress: true,
  },
};

const sectionTypeLabel = (section) => ({
  hero: 'Hero Banner',
  'flash-deals': 'Flash Deals',
  'price-drop': "Tonight's Price Drop",
  categories: 'Category Section',
  'product-carousel': section.settings?.title || 'Product Carousel',
  'promo-banner': 'Cards Carousel',
  'custom-html': 'Announcement Card',
  'combo-packs': 'Combo Packs',
  'reviews-faq': 'Reviews & FAQs',
}[section.type] || section.label || section.type);

function WebsitePreview({ config, products, banners, device, previewPage, isLight, previewRef }) {
  const width = device === 'mobile' ? 390 : device === 'tablet' ? 768 : '100%';
  const previewProducts = products.slice(0, 4);
  const hero = banners[0];
  const accent = config.theme?.accent || '#C9A84C';

  return (
    <div ref={previewRef} className="overflow-auto rounded-b-2xl bg-[#07111a] p-3 sm:p-5">
      <div
        className="mx-auto min-h-[600px] overflow-hidden rounded-xl border border-white/10 bg-[#070d12] text-white shadow-2xl transition-[width] duration-300"
        style={{ width: typeof width === 'number' ? `${width}px` : width, maxWidth: '100%' }}
      >
        {previewPage !== 'cart' && previewPage !== 'checkout' && config.theme?.announcement && (
          <div className="truncate px-3 py-1.5 text-center text-[9px] font-bold text-black" style={{ backgroundColor: accent }}>
            {config.theme.announcement}
          </div>
        )}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-full border text-[10px] font-black" style={{ color: accent, borderColor: accent }}>J</span>
            <span className="text-[10px] font-black leading-tight tracking-wider">JHYAAP<br />STATION</span>
          </div>
          {device !== 'mobile' && (
            <div className="hidden min-w-0 flex-1 items-center gap-3 text-[8px] text-gray-300 md:flex">
              <span className="rounded-md bg-white/5 px-3 py-1.5 text-gray-500">{config.header?.searchPlaceholder || 'Search for brands, products...'}</span>
              {(config.header?.serviceArea || 'Kathmandu Valley').slice(0, 30)}
            </div>
          )}
          <span className="text-[9px] text-gray-300">♡　🛒</span>
        </div>
        {previewPage !== 'cart' && previewPage !== 'checkout' && (
          <nav className="flex gap-4 overflow-hidden border-b border-white/10 px-4 py-2 text-[8px] text-gray-300">
            {['All Categories', 'Flash Deals', "Tonight's Price Drop", 'Trending Products', 'New Arrivals', 'All Products'].map((item) => <span key={item} className="shrink-0">{item}</span>)}
          </nav>
        )}
        <main className="space-y-4 px-3 py-4 sm:space-y-5 sm:px-5">
          {previewPage === 'home' ? config.sections.filter((section) => section.visible !== false).map((section) => {
            const settings = section.settings || {};
            if (section.type === 'hero') {
              return (
                <section key={section.id} className="grid gap-2 md:grid-cols-[2.2fr_0.8fr]">
                  <div className="relative flex min-h-40 items-end overflow-hidden rounded-lg bg-cover bg-center p-4 sm:min-h-56 sm:p-6" style={{ backgroundImage: `linear-gradient(90deg,rgba(0,0,0,.88),rgba(0,0,0,.16)),url("${hero?.image || ''}")` }}>
                    <div className="max-w-sm">
                      <p className="text-[8px] font-bold uppercase tracking-widest" style={{ color: accent }}>LATE NIGHT DELIVERY</p>
                      <h2 className="mt-1 text-lg font-black leading-tight sm:text-2xl">{hero?.title || 'Your favourites, all in one place.'}</h2>
                      <p className="mt-1 line-clamp-2 text-[9px] text-gray-300 sm:text-[10px]">{hero?.subtitle || 'Premium drinks delivered to your door.'}</p>
                      <span className="mt-3 inline-flex rounded-md px-3 py-1.5 text-[9px] font-bold text-black" style={{ backgroundColor: accent }}>{hero?.cta || 'Shop Now'} →</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 md:grid-cols-1">
                    {[
                      ['Delivery Hours', config.header?.hours || '10 PM – 4 AM'],
                      ['Service Area', config.header?.serviceArea || 'Kathmandu Valley'],
                      ['Age Verification', config.header?.ageNotice || '18+ · Valid ID required'],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-white/10 bg-[#101820] p-2 sm:p-3">
                        <p className="text-[7px] uppercase text-gray-500">{label}</p>
                        <p className="mt-1 line-clamp-2 text-[8px] font-semibold sm:text-[9px]">{value}</p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            }
            if (section.type === 'custom-html') {
              return (
                <section key={section.id} className="rounded-lg border border-white/10 bg-[#101820] p-4">
                  <p className="text-[7px] font-bold uppercase tracking-widest" style={{ color: accent }}>ANNOUNCEMENT</p>
                  <h3 className="mt-1 text-[11px] font-bold sm:text-sm">{settings.title || 'Special Announcement'}</h3>
                  <p className="mt-1 text-[8px] text-gray-300 sm:text-[9px]">{settings.subtitle || 'Share an update or promotion with your customers.'}</p>
                  <span className="mt-3 inline-flex rounded-md px-3 py-1.5 text-[8px] font-bold text-black" style={{ backgroundColor: accent }}>Order Now →</span>
                </section>
              );
            }
            if (section.type === 'categories') {
              const categoryNames = [...new Set(products.map((product) => product.category).filter(Boolean))].slice(0, 6);
              return (
                <section key={section.id}>
                  <h3 className="text-[11px] font-bold sm:text-sm">{settings.title || 'Shop by Category'}</h3>
                  <div className="mt-2 flex gap-2 overflow-hidden">
                    {(categoryNames.length ? categoryNames : ['Whisky', 'Vodka', 'Rum', 'Gin', 'Beer']).map((name) => (
                      <span key={name} className="min-w-0 flex-1 truncate rounded-md border border-white/10 bg-[#101820] px-2 py-2 text-center text-[8px] capitalize" style={{ color: accent }}>{name}</span>
                    ))}
                  </div>
                </section>
              );
            }
            if (section.type === 'promo-banner') {
              return (
                <section key={section.id} className="grid grid-cols-2 gap-2">
                  {['banner1', 'banner2'].map((key) => {
                    const banner = settings[key] || {};
                    return (
                      <div key={key} className="relative flex min-h-24 items-end overflow-hidden rounded-lg bg-cover bg-center p-3 sm:min-h-32 sm:p-4" style={{ backgroundImage: `linear-gradient(90deg,rgba(0,0,0,.85),rgba(0,0,0,.2)),url("${banner.image || ''}")` }}>
                        <div>
                          <p className="text-[7px] font-bold" style={{ color: accent }}>{banner.tag || 'FEATURED'}</p>
                          <h3 className="mt-1 line-clamp-1 text-[10px] font-bold sm:text-xs">{banner.title || 'Featured offer'}</h3>
                          <p className="mt-1 line-clamp-1 text-[8px] text-gray-300">{banner.subtitle || 'Add a short promotion'}</p>
                        </div>
                      </div>
                    );
                  })}
                </section>
              );
            }
            if (['flash-deals', 'price-drop', 'product-carousel'].includes(section.type)) {
              const title = settings.title || sectionTypeLabel(section);
              return (
                <section key={section.id}>
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <h3 className="text-[11px] font-bold sm:text-sm">{title}</h3>
                      {settings.subtitle && <p className="mt-0.5 text-[8px] text-gray-400">{settings.subtitle}</p>}
                    </div>
                    {section.type === 'flash-deals' && <span className="text-[8px]" style={{ color: accent }}>Ends at {settings.timerEnd || '04:00 AM'}</span>}
                    <span className="text-[8px]" style={{ color: accent }}>View All →</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(previewProducts.length ? previewProducts : [{ id: 'empty', name: 'Add products to preview', price: 0 }]).map((product) => (
                      <article key={`${section.id}-${product.id}`} className="overflow-hidden rounded-lg border border-white/10 bg-[#101820]">
                        {product.image ? <img src={product.image} alt="" className="h-16 w-full bg-[#e9e3d9] object-contain sm:h-20" /> : <div className="h-16 bg-[#18232b] sm:h-20" />}
                        <div className="p-2">
                          <p className="line-clamp-1 text-[8px] font-semibold">{product.name}</p>
                          <p className="mt-1 text-[8px] font-bold" style={{ color: accent }}>Rs. {Number(product.price || 0).toLocaleString()}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              );
            }
            if (section.type === 'combo-packs') {
              return (
                <section key={section.id} className="rounded-lg border border-white/10 bg-[#101820] p-3">
                  <p className="text-[8px] text-gray-400">{settings.subtitle || 'Free mixers included'}</p>
                  <h3 className="mt-1 text-[11px] font-bold sm:text-sm">{settings.title || 'Party Combo Packs'}</h3>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(previewProducts.length ? previewProducts : [{ id: 'empty-combo', name: 'Combo pack preview', price: 0 }]).map((product) => (
                      <article key={`${section.id}-${product.id}`} className="rounded-md border border-white/10 bg-black/20 p-2">
                        <p className="line-clamp-1 text-[8px] font-semibold">{product.name}</p>
                        <p className="mt-1 text-[8px] font-bold" style={{ color: accent }}>Rs. {Number(product.price || 0).toLocaleString()}</p>
                      </article>
                    ))}
                  </div>
                </section>
              );
            }
            if (section.type === 'reviews-faq') {
              const faqs = settings.faqs || [
                { q: 'How do I place an order?', a: 'Add products to your cart and follow the checkout steps.' },
                { q: 'Do you deliver after dark?', a: 'Delivery availability depends on your area and current hours.' },
              ];
              return (
                <section key={section.id} className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-white/10 bg-[#101820] p-3">
                    <p className="text-[7px] font-bold uppercase tracking-widest" style={{ color: accent }}>VERIFIED FEEDBACK</p>
                    <h3 className="mt-1 text-[10px] font-bold sm:text-xs">{settings.reviewsTitle || 'Customer Reviews'}</h3>
                    <div className="mt-2 space-y-2">
                      {['Fast delivery and helpful service.', 'Great selection and easy checkout.'].map((review) => (
                        <div key={review} className="rounded-md bg-black/20 p-2">
                          <p className="text-[8px] text-amber-300">★★★★★</p>
                          <p className="mt-1 text-[8px] text-gray-300">“{review}”</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#101820] p-3">
                    <h3 className="text-[10px] font-bold sm:text-xs">{settings.faqTitle || 'Common Questions'}</h3>
                    <div className="mt-2 space-y-2">
                      {faqs.slice(0, 3).map((faq, index) => (
                        <div key={`${section.id}-preview-faq-${index}`} className="border-b border-white/10 pb-2">
                          <p className="text-[8px] font-semibold">{faq.q || 'Question'}</p>
                          <p className="mt-1 line-clamp-2 text-[7px] text-gray-400">{faq.a || 'Answer'}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              );
            }
            return null;
          }) : previewPage === 'catalog' ? (
            <section className="space-y-3">
              <div>
                <p className="text-[8px] uppercase tracking-widest" style={{ color: accent }}>Store catalog</p>
                <h2 className="text-lg font-bold">{config.catalog?.title || 'All bottles'}</h2>
                <p className="text-[9px] text-gray-400">{config.catalog?.description || 'Browse our complete collection.'}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(previewProducts.length ? previewProducts : [{ id: 'empty', name: 'Add products to preview', price: 0 }]).map((product) => (
                  <article key={product.id} className="overflow-hidden rounded-lg border border-white/10 bg-[#101820]">
                    {product.image ? <img src={product.image} alt="" className="h-16 w-full bg-[#e9e3d9] object-contain sm:h-20" /> : <div className="h-16 bg-[#18232b] sm:h-20" />}
                    <div className="p-2">
                      <p className="line-clamp-1 text-[8px] font-semibold">{product.name}</p>
                      <p className="mt-1 text-[8px] font-bold" style={{ color: accent }}>Rs. {Number(product.price || 0).toLocaleString()}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : previewPage === 'cart' ? (
            <section className="mx-auto max-w-lg space-y-3 rounded-lg border border-white/10 bg-[#101820] p-4">
              <div>
                <h2 className="text-base font-bold">{config.cart?.title || 'Your Cart'}</h2>
                <p className="mt-1 text-[9px] text-gray-400">1 item ready for checkout</p>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md bg-black/20 p-3 text-[9px]">
                <span>{previewProducts[0]?.name || 'Sample product'} × 1</span>
                <span style={{ color: accent }}>Rs. {Number(previewProducts[0]?.price || 1200).toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-3 text-[9px]">
                <span>Items total</span><strong>Rs. {Number(previewProducts[0]?.price || 1200).toLocaleString()}</strong>
              </div>
              <button type="button" className="w-full rounded-md px-3 py-2 text-[9px] font-bold text-black" style={{ backgroundColor: accent }}>{config.cart?.checkoutButtonText || 'Proceed to Checkout'}</button>
              <p className="text-center text-[8px] text-gray-400">{config.cart?.assuranceText || 'Secure checkout'}</p>
            </section>
          ) : (
            <section className="mx-auto max-w-lg space-y-3 rounded-lg border border-white/10 bg-[#101820] p-4">
              <div>
                <p className="text-[8px] uppercase tracking-widest" style={{ color: accent }}>Checkout flow</p>
                <h2 className="mt-1 text-base font-bold">{config.checkout?.title || 'Secure, simple checkout'}</h2>
                <p className="mt-1 text-[9px] text-gray-400">{config.checkout?.description || 'From cart to delivery — simple, secure, and rewarding.'}</p>
              </div>
              <div className="space-y-2 rounded-md bg-black/20 p-3 text-[9px]">
                <div className="flex justify-between"><span>Delivery address</span><span className="text-gray-400">Kathmandu Valley</span></div>
                <div className="flex justify-between"><span>Payment method</span><span className="text-gray-400">Choose at checkout</span></div>
                <div className="flex justify-between border-t border-white/10 pt-2"><strong>Total bill</strong><strong style={{ color: accent }}>Rs. 1,200</strong></div>
              </div>
              <button type="button" className="w-full rounded-md px-3 py-2 text-[9px] font-bold text-black" style={{ backgroundColor: accent }}>{config.checkout?.placeOrderText || 'Place order'}</button>
              <p className="text-center text-[8px] text-gray-400">{config.checkout?.paymentNotice || 'Payment is verified by the store before processing.'}</p>
            </section>
          )}
          {previewPage !== 'cart' && previewPage !== 'checkout' && config.footer?.visible !== false && (
            <footer className="border-t border-white/10 pt-3 text-center text-[8px] text-gray-500">
              <p className="font-bold">{config.footer?.tagline || 'Jhyaap Station'}</p>
              <p className="mt-1">{config.footer?.subtagline || 'Raise Your Glass'} · {config.footer?.email || 'Contact us'}</p>
              {config.footer?.show18Notice !== false && <p className="mt-1">18+ · Drink responsibly</p>}
              <p className="mt-1">{config.footer?.copyright || '© 2026 Jhyaap Station. All rights reserved.'}</p>
            </footer>
          )}
        </main>
      </div>
      {isLight && <span className="sr-only">Light theme preview</span>}
    </div>
  );
}

function createSectionTemplate(type) {
  const templates = {
    hero: { id: 'hero-main', type: 'hero', label: 'Hero banner slider', visible: true, settings: {} },
    'flash-deals': { id: 'flash-deals', type: 'flash-deals', label: 'Flash Deals', visible: true, settings: { title: 'Flash Deals', timerEnd: '04:00 AM' } },
    'price-drop': { id: 'price-drop', type: 'price-drop', label: "Tonight's Price Drop", visible: true, settings: { title: "Tonight's Price Drop", subtitle: 'Limited-time offers', limit: 8 } },
    categories: { id: 'categories-bar', type: 'categories', label: 'Shop by Category', visible: true, settings: { title: 'Shop by Category' } },
    'all-products': { id: 'all-products', type: 'product-carousel', label: 'All Products', visible: true, settings: { title: 'All Products', subtitle: 'Browse the full selection', source: 'all-products', limit: 8 } },
    trending: { id: 'trending', type: 'product-carousel', label: 'Trending Products', visible: true, settings: { title: 'Trending Products', subtitle: 'Popular with customers', source: 'trending', limit: 8 } },
    'new-arrivals': { id: 'new-arrivals', type: 'product-carousel', label: 'New Arrivals', visible: true, settings: { title: 'New Arrivals', subtitle: 'Just added to the store', source: 'new-arrivals', limit: 8 } },
    'combo-packs': { id: 'combo-packs', type: 'combo-packs', label: 'Combo Packs', visible: true, settings: { title: 'Party Combo Packs', subtitle: 'Free mixers included' } },
    'custom-html': { id: 'announcement-card', type: 'custom-html', label: 'Announcement Card', visible: true, settings: { title: 'Special Announcement', subtitle: 'Share an update or promotion with your customers.' } },
    'reviews-faq': {
      id: 'reviews-faq',
      type: 'reviews-faq',
      label: 'Reviews & FAQs',
      visible: true,
      settings: {
        reviewsTitle: 'Customer Reviews',
        faqTitle: 'Common Questions',
        faqs: [
          { q: 'How do I place an order?', a: 'Add products to your cart and follow the checkout steps.' },
          { q: 'Do you deliver after dark?', a: 'Delivery availability depends on your area and current hours.' },
          { q: 'Why do I need to confirm I am 18+?', a: 'We verify age at delivery as required by law.' },
        ],
      },
    },
    'promo-banner': {
      id: 'promo-banner',
      type: 'promo-banner',
      label: 'Cards Carousel',
      visible: true,
      settings: {
        banner1: {
          title: 'Weekend Whiskey Offers',
          subtitle: 'Discover limited-time prices on select bottles.',
          tag: 'LIMITED TIME',
          image: 'https://images.unsplash.com/photo-1569529465841-dfecdab7503b?auto=format&fit=crop&w=800&q=80',
          cta: 'Shop Whiskeys',
          link: 'category=whiskey',
        },
        banner2: {
          title: 'Cold Craft Beers',
          subtitle: 'Explore chilled favorites for your next gathering.',
          tag: 'CHILLED',
          image: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?auto=format&fit=crop&w=800&q=80',
          cta: 'Shop Beers',
          link: 'category=beer',
        },
      },
    },
  };
  const template = templates[type];
  return template ? { ...template, id: `${template.id}-${Date.now()}`, settings: { ...template.settings } } : null;
}

async function requestPageBuilder(method = 'GET', config) {
  const isReadRequest = method === 'GET';
  const token = isReadRequest ? null : localStorage.getItem('nightowl_admin_token');
  const response = await fetchWithTimeout(`${API_BASE}/api/v1/page-builder`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(config ? { body: JSON.stringify({ config }) } : {}),
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 && !isReadRequest) {
    localStorage.removeItem('nightowl_admin_token');
    sessionManager.destroySession();
    throw new Error('Your admin session expired. Sign in again, then publish your changes.');
  }
  if (response.status === 401 && isReadRequest) {
    throw new Error('The backend rejected the public Website Builder settings request. Check that the admin and backend use the same API URL and current backend version.');
  }
  if (!response.ok) throw new Error(body.detail || `Website Builder request failed (${response.status}).`);
  return body;
}

export default function AdminPageBuilderPage() {
  const { theme } = useThemeStore();
  const products = useCatalogStore((state) => state.products);
  const banners = useCatalogStore((state) => state.banners);
  const isLight = theme === 'light';
  const [config, setConfig] = useState(null);
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [device, setDevice] = useState('desktop');
  const [previewPage, setPreviewPage] = useState('home');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [uploadingPromo, setUploadingPromo] = useState('');
  const [newSectionType, setNewSectionType] = useState('trending');
  const previewRef = useRef(null);
  const footerSettingsRef = useRef(null);

  useEffect(() => {
    let active = true;
    requestPageBuilder().then((data) => {
      if (!active) return;
      let draft = null;
      const savedDraft = localStorage.getItem(DRAFT_KEY);
      if (savedDraft) {
        try {
          draft = JSON.parse(savedDraft);
        } catch (draftError) {
          setError(`Saved draft could not be read: ${draftError.message}`);
        }
      }
      const loadedConfig = draft && Array.isArray(draft.sections) ? draft : data;
      const initialConfig = {
        ...loadedConfig,
        cart: { ...PAGE_COPY_DEFAULTS.cart, ...(loadedConfig.cart || {}) },
        checkout: { ...PAGE_COPY_DEFAULTS.checkout, ...(loadedConfig.checkout || {}) },
      };
      setConfig(initialConfig);
      setSelectedSectionId(initialConfig.sections[0]?.id || '');
      setHasDraft(Boolean(draft && Array.isArray(draft.sections)));
    }).catch((requestError) => {
      if (active) setError(requestError.message);
    });
    return () => { active = false; };
  }, []);

  const updateSection = (sectionId, update) => {
    setConfig((current) => ({
      ...current,
      sections: current.sections.map((section) => (
        section.id === sectionId ? update(section) : section
      )),
    }));
  };

  const updateSectionSetting = (sectionId, key, value) => {
    updateSection(sectionId, (section) => ({
      ...section,
      settings: { ...(section.settings || {}), [key]: value },
    }));
  };

  const updateNestedSetting = (sectionId, objectKey, key, value) => {
    updateSection(sectionId, (section) => ({
      ...section,
      settings: {
        ...(section.settings || {}),
        [objectKey]: { ...(section.settings?.[objectKey] || {}), [key]: value },
      },
    }));
  };

  const moveSection = (sectionIndex, offset) => {
    setConfig((current) => {
      const destination = sectionIndex + offset;
      if (destination < 0 || destination >= current.sections.length) return current;
      const sections = [...current.sections];
      [sections[sectionIndex], sections[destination]] = [sections[destination], sections[sectionIndex]];
      return { ...current, sections };
    });
  };

  const addSection = () => {
    if (newSectionType === 'hero' && config.sections.some((section) => section.type === 'hero')) {
      setError('The homepage can only have one hero slider. Edit the existing hero banners instead.');
      return;
    }
    const section = createSectionTemplate(newSectionType);
    if (!section) return;
    setError('');
    setConfig((current) => ({ ...current, sections: [...current.sections, section] }));
    setSelectedSectionId(section.id);
  };

  const removeSection = (sectionId) => {
    setConfig((current) => ({
      ...current,
      sections: current.sections.filter((section) => section.id !== sectionId),
    }));
    const nextSection = config.sections.find((section) => section.id !== sectionId);
    setSelectedSectionId(nextSection?.id || '');
  };

  const restoreReferenceLayout = () => {
    const templates = ['hero', 'flash-deals', 'price-drop', 'promo-banner', 'categories', 'trending', 'new-arrivals'];
    const stableIds = {
      hero: 'hero-main',
      'flash-deals': 'flash-deals',
      'price-drop': 'price-drop',
      'promo-banner': 'promo-banner',
      categories: 'categories-bar',
      trending: 'trending',
      'new-arrivals': 'new-arrivals',
    };
    setConfig((current) => {
      const sections = templates.map((type) => {
        const existing = type === 'trending'
          ? current.sections.find((section) => section.type === 'product-carousel' && section.settings?.source === 'trending')
          : type === 'new-arrivals'
            ? current.sections.find((section) => section.type === 'product-carousel' && section.settings?.source === 'new-arrivals')
          : type === 'categories'
            ? current.sections.find((section) => section.type === 'categories')
            : type === 'price-drop'
              ? current.sections.find((section) => section.type === 'price-drop' || (section.type === 'product-carousel' && section.settings?.source === 'price-drop'))
              : type === 'promo-banner'
                ? current.sections.find((section) => section.type === 'promo-banner')
                : current.sections.find((section) => section.type === type);
        const fallback = createSectionTemplate(type);
        return {
          ...(existing || fallback),
          id: stableIds[type],
          visible: true,
        };
      });
      return { ...current, sections };
    });
    setError('');
    setNotice('Reference sections applied. Save changes to remove other homepage sections and publish the new order.');
  };

  const updateGroup = (group, key, value) => {
    setConfig((current) => ({
      ...current,
      [group]: { ...(current[group] || {}), [key]: value },
    }));
  };

  const uploadPromoImage = async (sectionId, bannerKey, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const target = `${sectionId}:${bannerKey}`;
    setUploadingPromo(target);
    setError('');
    try {
      const uploaded = await uploadProductImage(file);
      updateNestedSetting(sectionId, bannerKey, 'image', uploaded.url);
    } catch (uploadError) {
      setError(uploadError.message || 'Could not upload promo image.');
    } finally {
      setUploadingPromo('');
      event.target.value = '';
    }
  };

  const updateFaq = (sectionId, faqIndex, key, value) => {
    updateSection(sectionId, (section) => {
      const faqs = [...(section.settings?.faqs || [])];
      faqs[faqIndex] = { ...faqs[faqIndex], [key]: value };
      return { ...section, settings: { ...section.settings, faqs } };
    });
  };

  const removeFaq = (sectionId, faqIndex) => {
    updateSection(sectionId, (section) => ({
      ...section,
      settings: {
        ...section.settings,
        faqs: (section.settings?.faqs || []).filter((_, index) => index !== faqIndex),
      },
    }));
  };

  const addFaq = (sectionId) => {
    updateSection(sectionId, (section) => ({
      ...section,
      settings: {
        ...section.settings,
        faqs: [...(section.settings?.faqs || []), { q: '', a: '' }],
      },
    }));
  };

  const save = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const saved = await requestPageBuilder('PUT', config);
      setConfig(saved);
      localStorage.removeItem(DRAFT_KEY);
      setHasDraft(false);
      setNotice('Website changes published.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(config));
      setHasDraft(true);
      setError('');
      setNotice('Draft saved on this device. Publish changes to update the live website.');
    } catch (draftError) {
      setError(`Draft could not be saved: ${draftError.message}`);
    }
  };

  const selectedSection = config?.sections.find((section) => section.id === selectedSectionId);
  const previewWebsite = () => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const editFooter = () => {
    window.requestAnimationFrame(() => footerSettingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 animate-fade-in">
      <header className="flex flex-col gap-5 rounded-2xl border border-[#C9A84C]/15 bg-gradient-to-r from-[#C9A84C]/5 to-transparent p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3">
          <AdminBackButton />
          <div>
            <div className="flex items-center gap-2">
              <h1 className={`font-display text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Website Builder</h1>
              <span className={`hidden items-center gap-1 text-xs sm:inline-flex ${hasDraft ? 'text-amber-500' : 'text-emerald-500'}`}>
                <Check size={14} /> {hasDraft ? 'Draft saved locally' : 'Ready to edit'}
              </span>
            </div>
            <p className={`mt-1 text-xs ${isLight ? 'text-gray-600' : 'text-night-400'}`}>Customize and preview the storefront before publishing.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button type="button" onClick={previewWebsite} className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-200'}`}>
            <Eye size={16} /> Preview
          </button>
          <button type="button" onClick={saveDraft} disabled={!config} className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50 ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-200'}`}>
            <Save size={16} /> Save Draft
          </button>
          <button type="button" onClick={() => save({ preventDefault() {} })} disabled={!config || saving} className="col-span-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#C9A84C] px-4 py-2 text-sm font-bold text-black transition-colors hover:bg-[#D9B85C] disabled:opacity-50 sm:col-span-1">
            <Globe size={16} /> {saving ? 'Publishing...' : 'Publish Changes'}
          </button>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-500">{notice}</p>}

      {!config ? (
        !error && <p className={`py-12 text-center ${isLight ? 'text-gray-500' : 'text-night-400'}`}>Loading homepage settings...</p>
      ) : (
        <>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(220px,0.78fr)_minmax(380px,1.5fr)] 2xl:grid-cols-[minmax(230px,0.82fr)_minmax(420px,1.8fr)_minmax(270px,0.95fr)]">
            <section className={`overflow-hidden rounded-2xl border ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#10141a]'}`}>
              <div className="border-b border-white/10 p-4">
                <h2 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Sections Manager</h2>
                <p className="mt-1 text-xs text-gray-500">Manage your website sections</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select className="input-field min-w-0 flex-1 text-xs" value={newSectionType} onChange={(event) => setNewSectionType(event.target.value)}>
                    <option value="hero">Hero slider</option>
                    <option value="custom-html">Announcement card</option>
                    <option value="categories">Category navigator</option>
                    <option value="flash-deals">Flash deals</option>
                    <option value="price-drop">Tonight's price drop</option>
                    <option value="trending">Product carousel</option>
                    <option value="all-products">All products</option>
                    <option value="combo-packs">Combo packs</option>
                    <option value="promo-banner">Promo cards</option>
                    <option value="reviews-faq">Reviews & FAQs</option>
                  </select>
                  <button type="button" onClick={addSection} aria-label="Add section" className="rounded-lg bg-[#C9A84C] p-2 text-black transition-colors hover:bg-[#D9B85C]"><Plus size={16} /></button>
                </div>
                <button type="button" onClick={editFooter} className="mt-2 w-full rounded-lg border border-[#C9A84C]/30 px-3 py-2 text-left text-xs font-semibold text-[#C9A84C] hover:bg-[#C9A84C]/10">
                  Edit site-wide footer
                </button>
                <p className="mt-1 text-[10px] text-gray-500">Footer settings apply across the storefront.</p>
                <button type="button" onClick={restoreReferenceLayout} className="mt-2 w-full rounded-lg border border-white/10 px-3 py-2 text-left text-xs text-gray-400 hover:border-[#C9A84C]/40 hover:text-[#C9A84C]">
                  Apply reference sections
                </button>
              </div>
              <div className="max-h-[470px] space-y-1 overflow-y-auto p-2">
                {config.sections.map((section, index) => {
                  const active = section.id === selectedSectionId;
                  return (
                    <div key={section.id} className={`flex items-center gap-1 rounded-xl border p-1.5 ${active ? 'border-[#C9A84C]/50 bg-[#C9A84C]/10' : 'border-transparent hover:bg-white/5'}`}>
                      <button type="button" onClick={() => setSelectedSectionId(section.id)} className="min-w-0 flex-1 px-2 py-1 text-left">
                        <span className={`block truncate text-xs font-semibold ${isLight ? 'text-gray-800' : 'text-gray-200'}`}>{sectionTypeLabel(section)}</span>
                        <span className="mt-0.5 block text-[10px] text-gray-500">{section.visible === false ? 'Hidden' : 'Visible'}</span>
                      </button>
                      <button type="button" aria-label={`Toggle ${sectionTypeLabel(section)}`} onClick={() => updateSection(section.id, (current) => ({ ...current, visible: current.visible === false }))} className={`rounded p-1 ${section.visible === false ? 'text-gray-500' : 'text-emerald-500'}`}>
                        {section.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                      <button type="button" aria-label={`Move ${sectionTypeLabel(section)} up`} disabled={index === 0} onClick={() => moveSection(index, -1)} className="rounded p-1 text-gray-500 disabled:opacity-30"><ArrowUp size={13} /></button>
                      <button type="button" aria-label={`Move ${sectionTypeLabel(section)} down`} disabled={index === config.sections.length - 1} onClick={() => moveSection(index, 1)} className="rounded p-1 text-gray-500 disabled:opacity-30"><ArrowDown size={13} /></button>
                      <button type="button" aria-label={`Remove ${sectionTypeLabel(section)}`} onClick={() => removeSection(section.id)} className="rounded p-1 text-red-400"><Trash2 size={13} /></button>
                    </div>
                  );
                })}
                {!config.sections.length && <p className="p-4 text-center text-xs text-gray-500">No sections. Add one to start building.</p>}
              </div>
            </section>

            <section className={`min-w-0 overflow-hidden rounded-2xl border ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#10141a]'}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-3">
                <div>
                  <h2 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Website Preview</h2>
                  <p className="mt-0.5 text-[10px] text-gray-500">Draft preview · updates as you edit</p>
                </div>
                <div className="flex gap-1 rounded-lg bg-black/20 p-1">
                  {[
                    ['home', 'Home'],
                    ['catalog', 'Catalog'],
                    ['cart', 'Cart'],
                    ['checkout', 'Checkout'],
                  ].map(([page, label]) => (
                    <button key={page} type="button" onClick={() => setPreviewPage(page)} aria-pressed={previewPage === page} className={`rounded-md px-2 py-1.5 text-[10px] ${previewPage === page ? 'bg-[#C9A84C] text-black' : 'text-gray-400 hover:text-white'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1 rounded-lg bg-black/20 p-1">
                  {[
                    ['desktop', Monitor, 'Desktop'],
                    ['tablet', Tablet, 'Tablet'],
                    ['mobile', Smartphone, 'Mobile'],
                  ].map(([size, Icon, label]) => (
                    <button key={size} type="button" onClick={() => setDevice(size)} aria-pressed={device === size} className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[10px] ${device === size ? 'bg-[#C9A84C] text-black' : 'text-gray-400 hover:text-white'}`}>
                      <Icon size={13} /><span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <WebsitePreview config={config} products={products} banners={banners} device={device} previewPage={previewPage} isLight={isLight} previewRef={previewRef} />
            </section>

            <section className={`rounded-2xl border p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#10141a]'}`}>
              <div className="border-b border-white/10 pb-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#C9A84C]">Edit Section</p>
                <h2 className={`mt-1 text-sm font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{selectedSection ? sectionTypeLabel(selectedSection) : 'Select a section'}</h2>
                <p className="mt-1 text-xs text-gray-500">Changes appear in the preview immediately.</p>
              </div>
              {selectedSection ? (
                <div className="space-y-3 pt-4">
                  {typeof selectedSection.settings?.title === 'string' && (
                    <label className="block text-xs font-medium text-gray-400">Title
                      <input className="input-field mt-1 w-full" maxLength={120} value={selectedSection.settings.title} onChange={(event) => updateSectionSetting(selectedSection.id, 'title', event.target.value)} />
                    </label>
                  )}
                  {['product-carousel', 'price-drop', 'custom-html'].includes(selectedSection.type) && (
                    <label className="block text-xs font-medium text-gray-400">Subtitle
                      <textarea className="input-field mt-1 min-h-20 w-full" maxLength={180} value={selectedSection.settings?.subtitle || ''} onChange={(event) => updateSectionSetting(selectedSection.id, 'subtitle', event.target.value)} />
                    </label>
                  )}
                  {selectedSection.type === 'flash-deals' && (
                    <label className="block text-xs font-medium text-gray-400">Countdown label
                      <input className="input-field mt-1 w-full" maxLength={40} value={selectedSection.settings?.timerEnd || ''} onChange={(event) => updateSectionSetting(selectedSection.id, 'timerEnd', event.target.value)} />
                    </label>
                  )}
                  {['price-drop', 'product-carousel'].includes(selectedSection.type) && (
                    <label className="block text-xs font-medium text-gray-400">Product limit
                      <input type="number" min="1" max="24" className="input-field mt-1 w-full" value={selectedSection.settings?.limit || 8} onChange={(event) => updateSectionSetting(selectedSection.id, 'limit', Math.max(1, Math.min(24, Number(event.target.value) || 1)))} />
                    </label>
                  )}
                  {selectedSection.type === 'product-carousel' && (
                    <label className="block text-xs font-medium text-gray-400">Product source
                      <select className="input-field mt-1 w-full" value={selectedSection.settings?.source || 'trending'} onChange={(event) => updateSectionSetting(selectedSection.id, 'source', event.target.value)}>
                        <option value="trending">Trending products</option><option value="new-arrivals">New arrivals</option><option value="flash-sale">Flash deals</option><option value="featured">Featured products</option><option value="all-products">All products</option>
                      </select>
                    </label>
                  )}
                  {selectedSection.type === 'promo-banner' && ['banner1', 'banner2'].map((key, index) => (
                    <fieldset key={key} className="space-y-2 rounded-lg border border-white/10 p-3">
                      <legend className="px-1 text-[10px] font-semibold text-[#C9A84C]">Card {index + 1}</legend>
                      {['title', 'subtitle', 'image', 'cta', 'link'].map((field) => (
                        <input key={field} aria-label={`Card ${index + 1} ${field}`} className="input-field w-full text-xs" placeholder={field[0].toUpperCase() + field.slice(1)} value={selectedSection.settings?.[key]?.[field] || ''} onChange={(event) => updateNestedSetting(selectedSection.id, key, field, event.target.value)} />
                      ))}
                      <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#C9A84C]">
                        <Upload size={13} /> Upload image
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => uploadPromoImage(selectedSection.id, key, event)} />
                      </label>
                    </fieldset>
                  ))}
                  {selectedSection.type === 'hero' && (
                    <Link to={adminPath('banners')} className="inline-flex items-center gap-2 rounded-lg border border-[#C9A84C]/30 px-3 py-2 text-xs font-semibold text-[#C9A84C]">
                      Edit hero banners <ExternalLink size={13} />
                    </Link>
                  )}
                  <label className="flex items-center gap-2 border-t border-white/10 pt-3 text-xs text-gray-400">
                    <input type="checkbox" checked={selectedSection.visible !== false} onChange={(event) => updateSection(selectedSection.id, (section) => ({ ...section, visible: event.target.checked }))} className="accent-[#C9A84C]" />
                    Show this section on the website
                  </label>
                </div>
              ) : <p className="py-8 text-center text-xs text-gray-500">Choose a section from the list to edit it.</p>}
            </section>
          </div>

          <section id="website-content-settings" className={`overflow-hidden rounded-2xl border ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#10141a]'}`}>
            <header className="border-b border-white/10 px-5 py-4">
              <h2 className={`text-lg font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>All website sections and page settings</h2>
              <p className="mt-1 text-sm text-gray-500">Every available storefront section and page-level setting is listed here. Changes update the preview and stay in draft until published.</p>
              <nav aria-label="Website settings sections" className="mt-4 flex flex-wrap gap-2">
                {[
                  ['announcement-settings', 'Announcement'],
                  ['header-settings', 'Header'],
                  ['footer-settings', 'Footer'],
                  ['catalog-settings', 'Product catalog'],
                  ['cart-settings', 'Cart'],
                  ['checkout-settings', 'Checkout'],
                  ['homepage-sections-settings', 'Homepage sections'],
                ].map(([id, label]) => (
                  <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${isLight ? 'border-gray-200 text-gray-700 hover:border-[#C9A84C]' : 'border-white/10 text-gray-300 hover:border-[#C9A84C]/50'}`}>
                    {label}
                  </button>
                ))}
              </nav>
            </header>
            <form onSubmit={save} className="space-y-6 border-t border-white/10 p-4 sm:p-6">
          <section id="announcement-settings" className={`scroll-mt-24 panel space-y-3 p-6 ${isLight ? 'bg-white' : ''}`}>
            <label htmlFor="announcement" className={`block text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
              Announcement bar
            </label>
            <input
              id="announcement"
              className="input-field w-full"
              maxLength={240}
              value={config.theme?.announcement || ''}
              onChange={(event) => setConfig((current) => ({
                ...current,
                theme: { ...current.theme, announcement: event.target.value },
              }))}
            />
            <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-night-400'}`}>
              Leave blank to hide the announcement bar. Maximum 240 characters.
            </p>
          </section>

          <section id="header-settings" className={`scroll-mt-24 panel space-y-5 p-6 ${isLight ? 'bg-white' : ''}`}>
            <div>
              <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Store header</h2>
              <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-night-400'}`}>These details are used in the storefront navigation.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['phone', 'Contact phone'],
                ['hours', 'Delivery hours'],
                ['serviceArea', 'Delivery service area'],
                ['ageNotice', 'Age verification note'],
                ['paymentNotice', 'Payment notice'],
                ['searchPlaceholder', 'Search placeholder'],
              ].map(([key, label]) => (
                <label key={key} className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  {label}
                  <input
                    className="input-field mt-1 w-full"
                    maxLength={140}
                    value={config.header?.[key] || ''}
                    onChange={(event) => updateGroup('header', key, event.target.value)}
                  />
                </label>
              ))}
            </div>
            <label className={`flex items-center gap-3 text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
              <input
                type="checkbox"
                checked={config.header?.showTopBar !== false}
                onChange={(event) => updateGroup('header', 'showTopBar', event.target.checked)}
                className="h-4 w-4 accent-[#C9A84C]"
              />
              Show the top navigation bar
            </label>
          </section>

          <section id="footer-settings" ref={footerSettingsRef} className={`scroll-mt-24 panel space-y-5 p-6 ${isLight ? 'bg-white' : ''}`}>
            <div>
              <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Store footer</h2>
              <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-night-400'}`}>This footer appears across the storefront. Manage its tagline, contact email, and notices here.</p>
            </div>
            <label className={`flex items-center gap-3 text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
              <input
                type="checkbox"
                checked={config.footer?.visible !== false}
                onChange={(event) => updateGroup('footer', 'visible', event.target.checked)}
                className="h-4 w-4 accent-[#C9A84C]"
              />
              Show footer on the storefront
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['tagline', 'Tagline'],
                ['subtagline', 'Secondary tagline'],
                ['email', 'Contact email'],
                ['copyright', 'Copyright text'],
              ].map(([key, label]) => (
                <label key={key} className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  {label}
                  <input
                    className="input-field mt-1 w-full"
                    maxLength={160}
                    value={config.footer?.[key] || ''}
                    onChange={(event) => updateGroup('footer', key, event.target.value)}
                  />
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-6">
              {[
                ['showQr', 'Show payment QR codes in footer'],
                ['show18Notice', 'Show age notice in footer'],
              ].map(([key, label]) => (
                <label key={key} className={`flex items-center gap-3 text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  <input
                    type="checkbox"
                    checked={config.footer?.[key] !== false}
                    onChange={(event) => updateGroup('footer', key, event.target.checked)}
                    className="h-4 w-4 accent-[#C9A84C]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </section>

          <section id="catalog-settings" className={`scroll-mt-24 panel space-y-4 p-6 ${isLight ? 'bg-white' : ''}`}>
            <div>
              <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Product catalog page</h2>
              <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-night-400'}`}>Customize the customer-facing product listing page.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                Page heading
                <input className="input-field mt-1 w-full" maxLength={100} value={config.catalog?.title || ''} onChange={(event) => updateGroup('catalog', 'title', event.target.value)} />
              </label>
              <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                Intro text
                <input className="input-field mt-1 w-full" maxLength={180} value={config.catalog?.description || ''} onChange={(event) => updateGroup('catalog', 'description', event.target.value)} />
              </label>
            </div>
            <label className={`flex items-center gap-3 text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
              <input
                type="checkbox"
                checked={config.catalog?.showFilters !== false}
                onChange={(event) => updateGroup('catalog', 'showFilters', event.target.checked)}
                className="h-4 w-4 accent-[#C9A84C]"
              />
              Show customer catalog filters
            </label>
          </section>

          <section id="cart-settings" className={`scroll-mt-24 panel space-y-5 p-6 ${isLight ? 'bg-white' : ''}`}>
            <div>
              <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Cart page</h2>
              <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-night-400'}`}>Edit customer-facing cart copy and choose which supporting elements appear.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['title', 'Cart heading'],
                ['emptyTitle', 'Empty cart heading'],
                ['browseButtonText', 'Continue shopping button'],
                ['checkoutButtonText', 'Checkout button'],
                ['assuranceText', 'Security note'],
              ].map(([key, label]) => (
                <label key={key} className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  {label}
                  <input className="input-field mt-1 w-full" maxLength={120} value={config.cart?.[key] || ''} onChange={(event) => updateGroup('cart', key, event.target.value)} />
                </label>
              ))}
              <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                Empty cart message
                <textarea className="input-field mt-1 min-h-20 w-full" maxLength={240} value={config.cart?.emptyMessage || ''} onChange={(event) => updateGroup('cart', 'emptyMessage', event.target.value)} />
              </label>
            </div>
            <div className="flex flex-wrap gap-6">
              {[
                ['showSteps', 'Show cart progress steps'],
                ['showAssurance', 'Show checkout security note'],
              ].map(([key, label]) => (
                <label key={key} className={`flex items-center gap-3 text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  <input type="checkbox" checked={config.cart?.[key] !== false} onChange={(event) => updateGroup('cart', key, event.target.checked)} className="h-4 w-4 accent-[#C9A84C]" />
                  {label}
                </label>
              ))}
            </div>
          </section>

          <section id="checkout-settings" className={`scroll-mt-24 panel space-y-5 p-6 ${isLight ? 'bg-white' : ''}`}>
            <div>
              <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Checkout page</h2>
              <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-night-400'}`}>Customize checkout messaging and progress visibility. Payment, age, address, and validation rules remain protected.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['title', 'Page heading'],
                ['description', 'Intro text'],
                ['placeOrderText', 'Place order button'],
                ['paymentNotice', 'Payment notice'],
              ].map(([key, label]) => (
                <label key={key} className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  {label}
                  <input className="input-field mt-1 w-full" maxLength={180} value={config.checkout?.[key] || ''} onChange={(event) => updateGroup('checkout', key, event.target.value)} />
                </label>
              ))}
              <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                Empty checkout message
                <input className="input-field mt-1 w-full" maxLength={180} value={config.checkout?.emptyMessage || ''} onChange={(event) => updateGroup('checkout', 'emptyMessage', event.target.value)} />
              </label>
            </div>
            <label className={`flex items-center gap-3 text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
              <input type="checkbox" checked={config.checkout?.showProgress !== false} onChange={(event) => updateGroup('checkout', 'showProgress', event.target.checked)} className="h-4 w-4 accent-[#C9A84C]" />
              Show checkout progress indicator
            </label>
          </section>

          <section id="homepage-sections-settings" className={`scroll-mt-24 panel divide-y p-6 ${isLight ? 'bg-white divide-gray-200' : 'divide-white/10'}`}>
            <div className="pb-4">
              <h2 className={`text-lg font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Homepage sections</h2>
              <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-night-400'}`}>Reorder sections, hide them temporarily, or edit the supported section content.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <select className="input-field min-w-48" value={newSectionType} onChange={(event) => setNewSectionType(event.target.value)}>
                      <option value="hero">Hero slider</option>
                      <option value="custom-html">Announcement card</option>
                      <option value="categories">Category navigator</option>
                      <option value="flash-deals">Flash deals</option>
                      <option value="price-drop">Tonight's price drop</option>
                      <option value="trending">Product carousel</option>
                      <option value="all-products">All products</option>
                      <option value="combo-packs">Combo packs</option>
                      <option value="promo-banner">Promo cards</option>
                      <option value="reviews-faq">Reviews & FAQs</option>
                    </select>
                    <button type="button" onClick={addSection} className="inline-flex items-center gap-2 rounded-lg border border-[#C9A84C]/40 px-3 py-2 text-sm text-[#C9A84C]">
                      <Plus size={16} /> Add section
                    </button>
                    <button type="button" onClick={restoreReferenceLayout} className="inline-flex items-center gap-2 rounded-lg border border-gray-500/20 px-3 py-2 text-sm text-gray-500">
                      <RotateCcw size={15} /> Apply reference sections
                    </button>
                  </div>
                  <p className={`mt-2 text-xs ${isLight ? 'text-gray-500' : 'text-night-400'}`}>
                    Applies the reference section order and removes sections not shown in the reference. Save changes to publish.
                  </p>
                </div>
                {config.sections.map((section, sectionIndex) => (
              <div key={section.id} className="space-y-4 py-5">
                <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  aria-label={`${section.visible === false ? 'Show' : 'Hide'} ${section.label}`}
                  onClick={() => updateSection(section.id, (current) => ({ ...current, visible: current.visible === false }))}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${section.visible === false ? 'bg-gray-500/10 text-gray-500' : 'bg-green-500/10 text-green-500'}`}
                >
                  {section.visible === false ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
                <div className="min-w-[180px] flex-1">
                  <p className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{section.label || section.id}</p>
                  <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-night-400'}`}>{section.type}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label={`Move ${section.label} up`} disabled={sectionIndex === 0} onClick={() => moveSection(sectionIndex, -1)} className="rounded-lg border border-gray-500/20 p-2 text-gray-500 disabled:opacity-30">
                    <ArrowUp size={16} />
                  </button>
                  <button type="button" aria-label={`Move ${section.label} down`} disabled={sectionIndex === config.sections.length - 1} onClick={() => moveSection(sectionIndex, 1)} className="rounded-lg border border-gray-500/20 p-2 text-gray-500 disabled:opacity-30">
                    <ArrowDown size={16} />
                  </button>
                  <button type="button" aria-label={`Remove ${section.label}`} onClick={() => removeSection(section.id)} className="rounded-lg border border-red-500/20 p-2 text-red-500">
                    <Trash2 size={15} />
                  </button>
                </div>
                {typeof section.settings?.title === 'string' && (
                  <input
                    aria-label={`${section.label} title`}
                    className="input-field min-w-[220px] flex-1"
                    maxLength={120}
                    value={section.settings.title}
                    onChange={(event) => updateSectionSetting(section.id, 'title', event.target.value)}
                  />
                )}
                <span className={`text-xs font-medium ${section.visible === false ? 'text-gray-500' : 'text-green-500'}`}>
                  {section.visible === false ? 'Hidden' : 'Visible'}
                </span>
              </div>
              {['custom-html', 'product-carousel', 'price-drop', 'combo-packs', 'categories'].includes(section.type) && (
                <label className={`block text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  Subtitle
                  <input
                    className="input-field mt-1 w-full"
                    maxLength={180}
                    value={section.settings?.subtitle || ''}
                    onChange={(event) => updateSectionSetting(section.id, 'subtitle', event.target.value)}
                  />
                </label>
              )}
              {section.type === 'flash-deals' && (
                <label className={`block max-w-xs text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  Countdown label
                  <input className="input-field mt-1 w-full" maxLength={40} value={section.settings?.timerEnd || ''} onChange={(event) => updateSectionSetting(section.id, 'timerEnd', event.target.value)} />
                </label>
              )}
              {section.type === 'product-carousel' && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                    Product source
                    <select className="input-field mt-1 w-full" value={section.settings?.source || 'trending'} onChange={(event) => updateSectionSetting(section.id, 'source', event.target.value)}>
                      <option value="trending">Trending products</option>
                      <option value="flash-sale">Flash deals</option>
                      <option value="price-drop">Tonight's price drop</option>
                      <option value="new-arrivals">New arrivals</option>
                      <option value="featured">Featured products</option>
                      <option value="all-products">All products</option>
                      <option value="category">Category</option>
                    </select>
                  </label>
                  {section.settings?.source === 'category' && (
                    <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                      Category slug
                      <input className="input-field mt-1 w-full" maxLength={80} value={section.settings?.category || ''} onChange={(event) => updateSectionSetting(section.id, 'category', event.target.value)} />
                    </label>
                  )}
                  <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                    Product limit
                    <input type="number" min="1" max="24" className="input-field mt-1 w-full" value={section.settings?.limit || 8} onChange={(event) => updateSectionSetting(section.id, 'limit', Math.max(1, Math.min(24, Number(event.target.value) || 1)))} />
                  </label>
                  <label className={`text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                    Presentation
                    <select className="input-field mt-1 w-full" value={section.settings?.scrollMode || 'horizontal-snap'} onChange={(event) => updateSectionSetting(section.id, 'scrollMode', event.target.value)}>
                      <option value="horizontal-snap">Horizontal carousel</option>
                      <option value="grid">Product grid</option>
                    </select>
                  </label>
                </div>
              )}
              {section.type === 'price-drop' && (
                <label className={`block max-w-xs text-sm font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                  Product limit
                  <input type="number" min="1" max="24" className="input-field mt-1 w-full" value={section.settings?.limit || 8} onChange={(event) => updateSectionSetting(section.id, 'limit', Math.max(1, Math.min(24, Number(event.target.value) || 1)))} />
                </label>
              )}
              {section.type === 'promo-banner' && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {['banner1', 'banner2'].map((bannerKey, bannerIndex) => (
                    <fieldset key={bannerKey} className={`space-y-3 rounded-xl border p-4 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                      <legend className={`px-2 text-sm font-semibold ${isLight ? 'text-gray-800' : 'text-white'}`}>Promo card {bannerIndex + 1}</legend>
                      {[
                        ['title', 'Title'],
                        ['subtitle', 'Subtitle'],
                        ['tag', 'Tag'],
                        ['image', 'Image URL'],
                        ['cta', 'Button text'],
                        ['link', 'Destination link'],
                      ].map(([key, label]) => (
                        <label key={key} className={`block text-xs font-medium ${isLight ? 'text-gray-600' : 'text-night-300'}`}>
                          {label}
                          <input className="input-field mt-1 w-full" maxLength={220} value={section.settings?.[bannerKey]?.[key] || ''} onChange={(event) => updateNestedSetting(section.id, bannerKey, key, event.target.value)} />
                        </label>
                      ))}
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#C9A84C]">
                        <Upload size={14} />
                        {uploadingPromo === `${section.id}:${bannerKey}` ? 'Uploading image...' : 'Upload promo image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          disabled={Boolean(uploadingPromo)}
                          onChange={(event) => uploadPromoImage(section.id, bannerKey, event)}
                        />
                      </label>
                    </fieldset>
                  ))}
                </div>
              )}
              {section.type === 'reviews-faq' && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ['reviewsTitle', 'Reviews heading'],
                      ['faqTitle', 'FAQ heading'],
                    ].map(([key, label]) => (
                      <label key={key} className={`text-xs font-medium ${isLight ? 'text-gray-700' : 'text-night-300'}`}>
                        {label}
                        <input
                          className="input-field mt-1 w-full"
                          maxLength={100}
                          value={section.settings?.[key] || ''}
                          onChange={(event) => updateSectionSetting(section.id, key, event.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`text-sm font-semibold ${isLight ? 'text-gray-800' : 'text-white'}`}>Frequently asked questions</h3>
                    <button type="button" onClick={() => addFaq(section.id)} className="inline-flex items-center gap-1 rounded-lg border border-gray-500/20 px-3 py-2 text-xs font-semibold text-[#C9A84C]">
                      <Plus size={14} /> Add question
                    </button>
                  </div>
                  {(section.settings?.faqs || []).map((faq, faqIndex) => (
                    <div key={`${section.id}-faq-${faqIndex}`} className={`grid gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_1fr_auto] ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                      <input aria-label={`Question ${faqIndex + 1}`} className="input-field w-full" maxLength={180} value={faq.q || ''} placeholder="Question" onChange={(event) => updateFaq(section.id, faqIndex, 'q', event.target.value)} />
                      <input aria-label={`Answer ${faqIndex + 1}`} className="input-field w-full" maxLength={500} value={faq.a || ''} placeholder="Answer" onChange={(event) => updateFaq(section.id, faqIndex, 'a', event.target.value)} />
                      <button type="button" aria-label={`Remove question ${faqIndex + 1}`} onClick={() => removeFaq(section.id, faqIndex)} className="rounded-lg p-2 text-red-500 hover:bg-red-500/10">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              </div>
            ))}
          </section>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-6 py-3 font-semibold text-black transition-colors hover:bg-[#D9B85C] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save size={18} />
            {saving ? 'Saving...' : 'Save homepage'}
          </button>
        </form>
          </section>
        </>
      )}
    </div>
  );
}
