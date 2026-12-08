import { Facebook, Instagram, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import { STORE_INFO } from '@/lib/storeInfo';
import { useAppStore } from '@/store/appStore';
import { useCatalogStore } from '@/store/catalogStore';
import { useThemeStore } from '@/store/themeStore';

const quickLinks = [
  ['Home', 'home'],
  ['Deals', 'deals'],
  ['Trending', 'trending'],
  ['New Arrivals', 'new-arrivals'],
  ['All Products', 'all-products'],
  ['Brands', 'brands'],
  ['Combo Offers', 'combo-offers'],
  ['My Orders', 'my-orders'],
];

const companyLinks = [
  ['About Us', 'about us'],
  ['How It Works', 'how it works'],
  ['Delivery Areas', 'delivery areas'],
  ['Offers & Promotions', 'offers & promotions'],
  ['Reviews', 'reviews'],
  ['FAQ', 'faq'],
  ['Contact', 'contact'],
];

export default function Footer() {
  const { setPage } = useAppStore();
  const pageBuilder = useCatalogStore((state) => state.pageBuilder);
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const footerSettings = pageBuilder?.footer || {};
  const footerTagline = footerSettings.tagline || 'JHYAAP STATION';
  const footerSubtagline = footerSettings.subtagline || 'Raise Your Glass';
  const copyrightText = footerSettings.copyright || `© ${new Date().getFullYear()} Jhyaap Station. All rights reserved.`;
  const storePhone = pageBuilder?.header?.phone || STORE_INFO.phone;
  const storeEmail = footerSettings.email || STORE_INFO.email;
  const show18Notice = footerSettings.show18Notice !== false;

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  const handleQuickLink = (target) => {
    if (target === 'home' || target === 'deals' || target === 'trending' || target === 'combo-offers') {
      setPage('home');
      if (target !== 'home') {
        const sectionId = {
          deals: 'deals',
          trending: 'trending',
          'combo-offers': 'combos',
        }[target];
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      } else {
        scrollToTop();
      }
      return;
    }

    setPage(target === 'my-orders' ? 'orders' : 'products');
    scrollToTop();
  };

  const handleCompanyLink = (target) => {
    const page = {
      'about us': 'about',
      'how it works': 'faqs',
      'delivery areas': 'faqs',
      'offers & promotions': 'products',
      reviews: 'reviews',
      faq: 'faqs',
      contact: 'contact',
    }[target] || 'home';
    setPage(page);
    scrollToTop();
  };

  const headingClass = `mb-4 text-xs font-bold uppercase tracking-[0.18em] text-[#B98724] ${isLight ? '' : 'text-[#D7AE55]'}`;
  const linkClass = `block w-fit py-1 text-sm transition-colors ${
    isLight ? 'text-slate-600 hover:text-slate-950' : 'text-slate-400 hover:text-white'
  }`;
  const mutedClass = isLight ? 'text-slate-600' : 'text-slate-400';

  return (
    <footer className={`w-full border-t pb-24 md:pb-0 ${
      isLight ? 'border-slate-200 bg-[#F8F9FB] text-slate-900' : 'border-white/10 bg-[#0B0D10] text-white'
    }`}>
      <div className={`border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-8 gap-y-10 px-5 py-10 sm:px-8 md:grid-cols-3 md:gap-12 md:px-10 md:py-12">
          <nav aria-label="Quick links">
            <h3 className={headingClass}>Quick Links</h3>
            <ul className="space-y-0.5">
              {quickLinks.map(([label, target]) => (
                <li key={target}>
                  <button type="button" onClick={() => handleQuickLink(target)} className={linkClass}>{label}</button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => handleQuickLink('all-products')} className={`${linkClass} inline-flex items-center gap-2`}>
                  Shop All <span aria-hidden="true">→</span>
                </button>
              </li>
            </ul>
          </nav>

          <div>
            <nav aria-label="Company and help">
              <h3 className={headingClass}>Company & Help</h3>
              <ul className="space-y-0.5">
                {companyLinks.map(([label, target]) => (
                  <li key={target}>
                    <button type="button" onClick={() => handleCompanyLink(target)} className={linkClass}>{label}</button>
                  </li>
                ))}
              </ul>
            </nav>

          </div>

          <div className="col-span-2 md:col-span-1">
            <h3 className={headingClass}>Get Connected</h3>
            <div className={`mb-7 flex w-fit items-center gap-2 rounded-xl p-2 ${isLight ? 'bg-slate-100' : 'bg-white/[0.04]'}`}>
              {[
                [STORE_INFO.facebook, 'Facebook', Facebook],
                [STORE_INFO.instagram, 'Instagram', Instagram],
                [STORE_INFO.whatsapp, 'WhatsApp', Send],
              ].map(([href, label, Icon]) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open Jhyaap Station on ${label}`}
                  className={`grid h-10 w-10 place-items-center rounded-full border transition-colors ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:border-[#C9A84C] hover:text-[#9A6B10]'
                      : 'border-white/15 text-slate-300 hover:border-[#C9A84C] hover:text-[#E5BD62]'
                  }`}
                >
                  <Icon size={17} strokeWidth={1.8} />
                </a>
              ))}
            </div>

            <h3 className={headingClass}>Contact Us</h3>
            <address className="space-y-3 not-italic">
              <a
                href={STORE_INFO.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-start gap-3 text-sm leading-6 transition-colors ${mutedClass} hover:text-[#B98724]`}
              >
                <MapPin size={17} className="mt-0.5 shrink-0 text-[#C9A84C]" />
                <span>{STORE_INFO.address}</span>
              </a>
              <a href={`mailto:${storeEmail}`} className={`flex items-start gap-3 text-sm leading-6 transition-colors ${mutedClass} hover:text-[#B98724]`}>
                <Mail size={17} className="mt-0.5 shrink-0 text-[#C9A84C]" />
                <span className="break-all">{storeEmail}</span>
              </a>
              <a href={`tel:${storePhone.replace(/[^\d+]/g, '')}`} className={`flex items-start gap-3 text-sm leading-6 transition-colors ${mutedClass} hover:text-[#B98724]`}>
                <Phone size={17} className="mt-0.5 shrink-0 text-[#C9A84C]" />
                <span>{storePhone}</span>
              </a>
              <a href={STORE_INFO.whatsapp} target="_blank" rel="noopener noreferrer" className={`flex items-start gap-3 text-sm leading-6 transition-colors ${mutedClass} hover:text-[#B98724]`}>
                <MessageCircle size={17} className="mt-0.5 shrink-0 text-[#C9A84C]" />
                <span>Chat with us on WhatsApp</span>
              </a>
            </address>
            <p className={`mt-5 text-xs ${mutedClass}`}>Serving Kathmandu, Lalitpur & Bhaktapur Valley</p>
          </div>
        </div>
      </div>

      <div className={`border-b ${isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-[#0E1013]'}`}>
        <div className="mx-auto flex max-w-7xl flex-col items-center px-5 py-8 text-center sm:px-8">
          <div className="mb-3 grid h-14 w-14 place-items-center rounded-full border border-[#C9A84C] bg-[#C9A84C]/5">
            <BrandLogo size="sm" />
          </div>
          <p className={`text-sm font-extrabold tracking-[0.2em] ${isLight ? 'text-slate-900' : 'text-white'}`}>{footerTagline}</p>
          <p className={`mt-1 text-[10px] uppercase tracking-[0.28em] ${mutedClass}`}>{footerSubtagline}</p>
          <p className={`mt-4 max-w-xl text-xs leading-5 ${mutedClass}`}>
            Your trusted late-night liquor delivery across Kathmandu Valley. Carefully selected bottles, delivered responsibly.
          </p>
        </div>
      </div>

      {show18Notice && (
        <div className={`border-b px-5 py-5 text-center ${isLight ? 'border-slate-200 bg-[#F8F9FB]' : 'border-white/10 bg-[#0B0D10]'}`}>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#B98724]">18+ Only · Drink Responsibly</p>
          <p className={`mx-auto mt-2 max-w-3xl text-xs leading-5 ${mutedClass}`}>
            Notice: Alcoholic beverages are not sold or delivered to anyone under 18. Please drink responsibly. Excessive alcohol consumption is harmful to your health. A valid ID may be requested at delivery.
          </p>
        </div>
      )}

      <div className={`${isLight ? 'bg-slate-100' : 'bg-[#08090B]'}`}>
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-4 text-center sm:px-8 md:flex-row md:text-left">
          <p className={`text-xs ${mutedClass}`}>{copyrightText}</p>
          <p className={`text-[11px] ${mutedClass}`}>Secure checkout · Verified payments · Responsible delivery</p>
        </div>
      </div>
    </footer>
  );
}
