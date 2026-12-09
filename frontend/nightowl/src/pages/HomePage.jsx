import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Megaphone, Minus, Plus, Star, Clock3, MapPin, BadgeCheck } from 'lucide-react';
import ProductCarousel from '@/components/ProductCarousel';
import ProductCard from '@/components/ProductCard';
import HeroCarousel from '@/components/HeroCarousel';
import CategoryCarousel from '@/components/CategoryCarousel';
import { useCatalogStore, getFeaturedProducts, getTrendingProducts, useCategories } from '@/store/catalogStore';
import { useAppStore } from '@/store/appStore';
import { useCartStore } from '@/store/cartStore';
import { useThemeStore } from '@/store/themeStore';
import { storeTestimonials } from '@/data/reviews';

const uniqueProducts = (items) => {
  const seen = new Set();
  return items.filter((product) => {
    const productId = String(product.id);
    if (seen.has(productId)) return false;
    seen.add(productId);
    return true;
  });
};

function CountdownTimer({ label = 'Ends at 4:00 AM NST' }) {
  const [timeLeft, setTimeLeft] = useState('00:00:00');

  useEffect(() => {
    const updateTimer = () => {
      const now = new Date();
      const target = new Date();
      const time = label.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      const displayedHour = time ? Number(time[1]) : 4;
      const hour = displayedHour % 12 + (time?.[3].toUpperCase() === 'PM' ? 12 : 0);
      const minute = time ? Number(time[2]) : 0;
      target.setHours(hour, minute, 0, 0);
      if (now >= target) {
        target.setDate(target.getDate() + 1);
      }
      const diff = target.getTime() - now.getTime();
      const h = Math.floor(diff / (1000 * 60 * 60)).toString().padStart(2, '0');
      const m = Math.floor((diff / (1000 * 60)) % 60).toString().padStart(2, '0');
      const s = Math.floor((diff / 1000) % 60).toString().padStart(2, '0');
      setTimeLeft(`${h}:${m}:${s}`);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [label]);

  return <span className="text-[#C9A84C] font-mono font-bold">{timeLeft}</span>;
}

export default function HomePage() {
  const {
    products,
    pageBuilder,
    trendingProductIds,
    trendingCustomProducts,
    flashSaleProductIds,
    flashSaleCustomProducts,
    banners,
  } = useCatalogStore();
  const categories = useCategories();
  const { setPage, setSelectedCategory, setOnlyDeals } = useAppStore();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const [reviewsExpanded, setReviewsExpanded] = useState(false);
  const [faqsExpanded, setFaqsExpanded] = useState(false);

  const featuredProducts = useMemo(() => uniqueProducts(getFeaturedProducts(products)), [products]);
  const trendingProducts = useMemo(() => {
    if (trendingProductIds.length === 0) return uniqueProducts(getTrendingProducts(products));
    return uniqueProducts([
      ...products.filter((product) => trendingProductIds.includes(product.id)),
      ...trendingCustomProducts.filter((product) => trendingProductIds.includes(product.id)),
    ]);
  }, [products, trendingProductIds, trendingCustomProducts]);
  const flashSaleProducts = useMemo(() => {
    if (flashSaleProductIds.length === 0) return uniqueProducts(featuredProducts);
    return uniqueProducts([
      ...products.filter((product) => flashSaleProductIds.includes(product.id)),
      ...flashSaleCustomProducts.filter((product) => flashSaleProductIds.includes(product.id)),
    ]);
  }, [products, flashSaleProductIds, flashSaleCustomProducts, featuredProducts]);

  // Section list from Page Builder (or fallback default sequence)
  const sections = useMemo(() => {
    if (pageBuilder?.sections && Array.isArray(pageBuilder.sections)) {
      return pageBuilder.sections.filter((s) => s.visible !== false);
    }
    return [
      { id: 'hero', type: 'hero', visible: true },
      { id: 'flash-deals', type: 'flash-deals', visible: true },
      { id: 'trending', type: 'product-carousel', settings: { title: 'Trending Products', source: 'trending' }, visible: true },
      { id: 'new-arrivals', type: 'product-carousel', settings: { title: 'New Arrivals', source: 'new-arrivals' }, visible: true },
      { id: 'reviews-faq', type: 'reviews-faq', visible: true },
    ];
  }, [pageBuilder]);

  // Filter product lists by source setting
  const getProductsForSource = (source, categoryName, limit = 8) => {
    let items = products;
    if (source === 'trending') items = trendingProducts;
    else if (source === 'featured') items = featuredProducts;
    else if (source === 'new-arrivals') items = [...products].reverse();
    else if (source === 'flash-sale') items = flashSaleProducts;
    else if (source === 'price-drop') {
      const discounted = products.filter((product) => Number(product.originalPrice) > Number(product.price));
      items = discounted.length ? discounted : products.filter((product) => product.badge);
    }
    else if (source === 'combo') items = products.filter((p) => p.category === 'combo');
    else if (categoryName) items = products.filter((p) => p.category === categoryName);
    return uniqueProducts(items).slice(0, limit);
  };

  const handleBannerCTA = (link) => {
    if (!link) return;
    if (link.includes('category=')) {
      const cat = link.split('category=')[1];
      setSelectedCategory(cat);
      setPage('products');
    } else {
      setPage('products');
    }
  };

  return (
    <div
      className={`customer-home font-sans selection:bg-[#C9A84C]/20 w-full overflow-x-hidden box-border space-y-5 md:space-y-8 pb-16 transition-colors duration-300 ${
        isLight ? 'bg-gray-50' : 'bg-[#0A0A0A]'
      }`}
    >
      {/* Dynamic Announcement Top Bar from Page Builder Theme */}
      {pageBuilder?.theme?.announcement && (
        <div className="bg-[#17191f] text-white font-semibold text-center py-2 px-4 text-xs md:text-sm tracking-wide shadow-sm">
          {pageBuilder.theme.announcement}
        </div>
      )}

      {/* DYNAMIC SECTION RENDERER LOOP */}
      {sections.map((section) => {
        const { id, type, settings = {} } = section;

        // 1. HERO SECTION
        if (type === 'hero') {
          if (!banners.length) return null;
          return (
            <div key={id} className="max-w-[1440px] mx-auto px-3 md:px-6 animate-in fade-in duration-300">
              <div className="grid gap-3 xl:grid-cols-[minmax(0,2.4fr)_minmax(260px,0.8fr)]">
                <HeroCarousel />
                <aside className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-1">
                  {[
                    { icon: Clock3, title: 'Delivery hours', value: pageBuilder?.header?.hours || '10:00 PM – 4:00 AM (NST)' },
                    { icon: MapPin, title: 'Service area', value: pageBuilder?.header?.serviceArea || 'Kathmandu Valley' },
                    { icon: BadgeCheck, title: 'Age verification', value: pageBuilder?.header?.ageNotice || '18+ · Valid ID required' },
                  ].map(({ icon: Icon, title, value }) => (
                    <div key={title} className={`flex items-center gap-3 rounded-xl border p-3 xl:gap-4 xl:p-5 ${
                      isLight ? 'border-gray-200 bg-white text-gray-900' : 'border-white/10 bg-[#111315] text-white'
                    }`}>
                      <Icon className="h-5 w-5 shrink-0 text-[#C9A84C] xl:h-6 xl:w-6" />
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wide text-gray-500">{title}</p>
                        <p className="mt-0.5 text-xs font-semibold leading-snug">{value}</p>
                      </div>
                    </div>
                  ))}
                </aside>
              </div>
            </div>
          );
        }

        // 2. CUSTOM HTML / ANNOUNCEMENT BANNER
        if (type === 'custom-html') {
          return (
            <div key={id} className="max-w-[1440px] mx-auto px-3 md:px-6">
              <div
                className={`rounded-xl border p-4 md:p-6 flex flex-col md:flex-row items-center justify-between gap-4 bg-gradient-to-r ${
                  settings.bgGradient || 'from-[#F4B63F]/20 via-[#F4B63F]/10 to-transparent'
                } ${isLight ? 'border-gray-200 bg-white text-gray-900' : 'border-white/10 bg-[#16110F] text-white'}`}
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-[#F4B63F]/15 p-3 text-[#9A6B10]">
                    <Megaphone className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base md:text-xl font-bold">{settings.title || 'Special Announcement'}</h3>
                    <p className={`text-xs md:text-sm mt-0.5 ${isLight ? 'text-gray-700' : 'text-[#DDDDDD]'}`}>
                      {settings.subtitle}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setPage('products')}
                  className="btn-primary rounded-lg text-xs md:text-sm whitespace-nowrap px-5 py-2.5"
                >
                  Order Now →
                </button>
              </div>
            </div>
          );
        }

        // 3. CATEGORIES CAROUSEL / NAVIGATOR
        if (type === 'categories') {
          return (
            <div key={id} id={id} className="max-w-[1440px] mx-auto px-3 md:px-6">
              <CategoryCarousel
                title={settings.title || 'Shop by Category'}
                subtitle={settings.subtitle || 'Browse our full collection of liquor, beers & wines'}
                categories={categories}
                onSelect={(catId) => {
                  setSelectedCategory(catId);
                  setPage('products');
                }}
              />
            </div>
          );
        }

        // 4. FLASH DEALS SECTION
        if (type === 'flash-deals') {
          if (!flashSaleProducts.length) return null;
          return (
            <section id="deals" key={id} className="max-w-[1440px] mx-auto px-3 md:px-6">
              <ProductCarousel
                label={(
                  <span className="inline-flex items-center gap-2">
                    {settings.timerEnd || 'Ends at 4:00 AM NST'}
                    <CountdownTimer label={settings.timerEnd} />
                  </span>
                )}
                title={settings.title || 'Flash Deals'}
                products={flashSaleProducts}
                variant="home"
                onAction={() => {
                  setOnlyDeals(true);
                  setPage('products');
                }}
                actionLabel="View all deals →"
              />
            </section>
          );
        }

        if (type === 'price-drop') {
          const priceDropProducts = getProductsForSource('price-drop', null, settings.limit || 8);
          if (!priceDropProducts.length) return null;
          return (
            <section id="price-drop" key={id} className="max-w-[1440px] mx-auto px-3 md:px-6">
              <ProductCarousel
                label={settings.subtitle || 'Limited-time offers'}
                title={settings.title || "Tonight's Price Drop"}
                products={priceDropProducts}
                variant="home"
                onAction={() => {
                  setOnlyDeals(true);
                  setPage('products');
                }}
                actionLabel="View all →"
              />
            </section>
          );
        }

        // 5. PRODUCT CAROUSEL / SHOWCASE
        if (type === 'product-carousel') {
          const carouselProducts = getProductsForSource(settings.source, settings.category, settings.limit || 8);
          if (!carouselProducts.length) return null;
          const scrollMode = settings.scrollMode || 'horizontal-snap';

          return (
            <div key={id} id={id} className="max-w-[1440px] mx-auto px-3 md:px-6">
              <div
                className={`border rounded-xl p-4 md:p-5 ${
                  isLight ? 'bg-white border-gray-200' : 'bg-[#16110F] border-white/10'
                }`}
              >
                {scrollMode === 'grid' ? (
                  <div>
                    <div className="mb-4 flex items-end justify-between">
                      <div>
                        <h2 className={`text-lg md:text-2xl font-bold font-display ${isLight ? 'text-gray-900' : 'text-white'}`}>{settings.title || section.label}</h2>
                        {settings.subtitle && <p className={`text-xs md:text-sm mt-0.5 ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{settings.subtitle}</p>}
                      </div>
                      <button onClick={() => setPage('products')} className="text-xs font-bold text-[#C9A84C] hover:underline">
                        Browse all →
                      </button>
                    </div>
                    <div className="hide-scrollbar -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 xl:mx-0 xl:grid xl:grid-cols-5 xl:overflow-visible xl:px-0 xl:pb-0 xl:gap-4">
                      {carouselProducts.map((p) => (
                        <div key={p.id} className="w-[68%] shrink-0 snap-start xl:w-auto xl:shrink">
                          <ProductCard product={p} variant="home" />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <ProductCarousel
                    label={settings.subtitle || 'Popular items'}
                    title={settings.title || section.label}
                    products={carouselProducts}
                    variant="home"
                    onAction={() => setPage('products')}
                    actionLabel="Browse all →"
                  />
                )}
              </div>
            </div>
          );
        }

        // 6. COMBO PACKS FEATURE
        if (type === 'combo-packs') {
          const comboProducts = uniqueProducts(products.filter((p) => p.category === 'combo'));
          if (!comboProducts.length) return null;
          return (
            <div key={id} className="max-w-[1440px] mx-auto px-3 md:px-6">
              <div
                className={`border rounded-[20px] md:rounded-[32px] p-4 md:p-8 shadow-xl ${
                  isLight ? 'bg-white border-gray-200' : 'bg-[#16110F] border-white/10'
                }`}
              >
                <ProductCarousel
                  label={settings.subtitle || 'Free mixers included'}
                  title={settings.title || 'Party Combo Packs'}
                  products={comboProducts}
                  variant="home"
                  onAction={() => {
                    setSelectedCategory('combo');
                    setPage('products');
                  }}
                  actionLabel="All Combo Packs ->"
                />
              </div>
            </div>
          );
        }

        // 7. DUAL PROMO BANNER CARDS
        if (type === 'promo-banner') {
          const { banner1, banner2 } = settings;
          return (
            <div key={id} className="max-w-[1440px] mx-auto px-3 md:px-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              {banner1 && (
                <div
                  onClick={() => handleBannerCTA(banner1.link)}
                  className="group relative h-48 md:h-60 rounded-2xl overflow-hidden cursor-pointer border border-white/10 shadow-lg transition-transform hover:-translate-y-1 duration-300"
                >
                  <img src={banner1.image} alt={banner1.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent p-5 md:p-8 flex flex-col justify-center">
                    {banner1.tag && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C] bg-white/10 backdrop-blur-md px-2.5 py-1 rounded-full w-fit mb-2">
                        {banner1.tag}
                      </span>
                    )}
                    <h3 className="text-xl md:text-2xl font-bold text-white">{banner1.title}</h3>
                    <p className="text-xs md:text-sm text-gray-300 mt-1">{banner1.subtitle}</p>
                    <button className="btn-primary text-xs w-fit mt-4">{banner1.cta || 'Shop Now'}</button>
                  </div>
                </div>
              )}

              {banner2 && (
                <div
                  onClick={() => handleBannerCTA(banner2.link)}
                  className="group relative h-48 md:h-60 rounded-2xl overflow-hidden cursor-pointer border border-white/10 shadow-lg transition-transform hover:-translate-y-1 duration-300"
                >
                  <img src={banner2.image} alt={banner2.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent p-5 md:p-8 flex flex-col justify-center">
                    {banner2.tag && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#C9A84C] bg-white/10 backdrop-blur-md px-2.5 py-1 rounded-full w-fit mb-2">
                        {banner2.tag}
                      </span>
                    )}
                    <h3 className="text-xl md:text-2xl font-bold text-white">{banner2.title}</h3>
                    <p className="text-xs md:text-sm text-gray-300 mt-1">{banner2.subtitle}</p>
                    <button className="btn-primary text-xs w-fit mt-4">{banner2.cta || 'Shop Now'}</button>
                  </div>
                </div>
              )}
            </div>
          );
        }

        // 8. REVIEWS & FAQ ACCORDION SECTION
        if (type === 'reviews-faq') {
          const reviewsContentId = `home-reviews-${id}`;
          const faqsContentId = `home-faqs-${id}`;
          const faqsList = settings.faqs || [
            { q: 'Where do you deliver?', a: 'We serve Kathmandu, Lalitpur and Bhaktapur Valley.' },
            { q: 'When are deliveries available?', a: pageBuilder?.header?.hours || 'Delivery hours are 10:00 PM to 4:00 AM (NST).' },
            { q: 'Do I need to show ID?', a: 'Customers must be 18 or older. A valid ID may be requested at delivery.' },
          ];

          return (
            <section key={id} className="max-w-[1440px] mx-auto px-3 md:px-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* CUSTOMER REVIEWS */}
              <div
                className={`border rounded-2xl ${reviewsExpanded ? 'p-4 md:p-6' : 'p-2.5 md:p-3'} flex flex-col shadow-sm ${
                  isLight ? 'bg-white border-gray-200' : 'bg-[#16110F] border-white/10'
                }`}
              >
                <div className={`${reviewsExpanded ? 'mb-3' : ''} flex items-center justify-between gap-3`}>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9A6B10]">Customer feedback</p>
                    <h3 className={`mt-1 text-2xl font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                      {settings.reviewsTitle || 'Customer reviews'}
                    </h3>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button type="button" onClick={() => setPage('reviews')} className="text-sm font-medium text-[#9A6B10] hover:underline">
                      All reviews
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewsExpanded((expanded) => !expanded)}
                      aria-label={`${reviewsExpanded ? 'Collapse' : 'Expand'} customer reviews`}
                      aria-expanded={reviewsExpanded}
                      aria-controls={reviewsContentId}
                      className={`inline-flex ${reviewsExpanded ? 'h-10 w-10' : 'h-8 w-8'} items-center justify-center rounded-full border transition-colors ${
                        isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-100' : 'border-white/20 text-gray-200 hover:bg-white/10'
                      }`}
                    >
                      {reviewsExpanded ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div id={reviewsContentId} hidden={!reviewsExpanded} className="space-y-3">
                  {storeTestimonials.slice(0, 3).map((review) => (
                    <article key={review.id} className={`rounded-lg border p-3 ${
                      isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'
                    }`}>
                      <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }, (_, index) => (
                          <Star key={index} className={`h-4 w-4 ${index < review.rating ? 'fill-[#C9A84C] text-[#C9A84C]' : 'text-gray-300'}`} />
                        ))}
                      </div>
                      <p className={`mt-1 text-[14px] leading-[18px] line-clamp-2 md:line-clamp-1 ${isLight ? 'text-gray-700' : 'text-gray-300'}`}>
                        “{review.text}”
                      </p>
                      <p className={`mt-1 text-xs font-medium ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                        {review.name} · {review.area}
                      </p>
                    </article>
                  ))}
                </div>
              </div>

              {/* FAQ ACCORDION CARD */}
              <div
                className={`border rounded-2xl ${faqsExpanded ? 'p-4 md:p-6' : 'p-2.5 md:p-3'} flex flex-col shadow-sm ${
                  isLight ? 'bg-white border-gray-200' : 'bg-[#16110F] border-white/10'
                }`}
              >
                <div>
                  <div className={`${faqsExpanded ? 'mb-4' : ''} flex items-center justify-between gap-3`}>
                    <h3 className={`text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>{settings.faqTitle || 'Common Questions'}</h3>
                    <button
                      type="button"
                      onClick={() => setFaqsExpanded((expanded) => !expanded)}
                      aria-label={`${faqsExpanded ? 'Collapse' : 'Expand'} common questions`}
                      aria-expanded={faqsExpanded}
                      aria-controls={faqsContentId}
                      className={`inline-flex ${faqsExpanded ? 'h-10 w-10' : 'h-8 w-8'} shrink-0 items-center justify-center rounded-full border transition-colors ${
                        isLight ? 'border-gray-300 text-gray-700 hover:bg-gray-100' : 'border-white/20 text-gray-200 hover:bg-white/10'
                      }`}
                    >
                      {faqsExpanded ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    </button>
                  </div>
                  <div id={faqsContentId} hidden={!faqsExpanded} className="space-y-2">
                    {faqsList.map((item, idx) => (
                      <FaqItem key={idx} item={item} isLight={isLight} />
                    ))}
                  </div>
                </div>

                <div className={`${faqsExpanded ? 'pt-4 mt-4 border-t border-white/10' : 'mt-1'} text-right`}>
                  <button onClick={() => setPage('faqs')} className="text-sm font-bold text-[#C9A84C] hover:underline">
                    See all FAQs →
                  </button>
                </div>
              </div>
            </section>
          );
        }

        return null;
      })}
    </div>
  );
}

function FaqItem({ item, isLight }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border-b py-3 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
      <button onClick={() => setOpen(!open)} className="w-full flex justify-between items-center text-left gap-2 group">
        <span className={`text-sm font-semibold ${isLight ? 'text-gray-800 group-hover:text-gray-900' : 'text-gray-200 group-hover:text-white'}`}>
          {item.q}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180 text-[#C9A84C]' : 'text-gray-400'}`} />
      </button>
      {open && <p className="text-xs text-[#C9A84C] leading-relaxed pt-2 animate-in fade-in duration-200">{item.a}</p>}
    </div>
  );
}
