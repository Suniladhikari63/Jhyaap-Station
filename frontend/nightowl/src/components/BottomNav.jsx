import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useCatalogStore, useCategories } from '@/store/catalogStore';
import { useThemeStore } from '@/store/themeStore';
import { Grid, Home, ShoppingBag, ShoppingCart, User, X } from 'lucide-react';
import { useState } from 'react';

const navItems = [
  { label: 'Home', page: 'home', Icon: Home },
  { label: 'Categories', page: 'categories', Icon: Grid },
  { label: 'Shop All', page: 'products', Icon: ShoppingBag, featured: true },
  { label: 'Cart', page: 'cart', Icon: ShoppingCart },
  { label: 'Account', page: 'profile', Icon: User },
];

export default function BottomNav() {
  const currentPage = useAppStore((s) => s.currentPage);
  const setPage = useAppStore((s) => s.setPage);
  const setSelectedCategory = useAppStore((s) => s.setSelectedCategory);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const setOnlyDeals = useAppStore((s) => s.setOnlyDeals);
  const totalItems = useCartStore((s) => s.getTotalItems());
  const user = useAuthStore((s) => s.user);
  const categories = useCategories();
  const pageBuilder = useCatalogStore((s) => s.pageBuilder);
  const { theme } = useThemeStore();
  const isLight = theme === 'light';

  const [openCategories, setOpenCategories] = useState(false);

  // Design system variant from Page Builder: 'mui' | 'antd' | 'figma' | 'classic'
  const navStyle = pageBuilder?.theme?.designSystem || 'mui';

  const handleNav = (page) => {
    setSearchQuery('');
    setSelectedCategory(null);
    setOnlyDeals(false);
    setPage(page);
    setOpenCategories(false);
  };

  const openCategoryMenu = () => {
    setSearchQuery('');
    setOnlyDeals(false);
    setOpenCategories((current) => !current);
  };

  const selectCategory = (categoryId) => {
    setSearchQuery('');
    setOnlyDeals(false);
    setSelectedCategory(categoryId);
    setPage('products');
    setOpenCategories(false);
  };

  // Dynamic container styling based on Design System
  const containerClass =
    navStyle === 'figma'
      ? 'mx-auto flex max-w-[580px] items-center justify-between gap-1 rounded-full border border-white/20 bg-[#16110F]/85 p-1.5 shadow-[0_20px_40px_rgba(0,0,0,0.6)] backdrop-blur-2xl'
      : navStyle === 'antd'
      ? 'mx-auto flex max-w-[640px] items-center justify-between gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-lg dark:bg-[#121212] dark:border-white/10'
      : isLight
      ? 'mx-auto flex max-w-[640px] items-center justify-between gap-1 rounded-[28px] border border-gray-200 bg-gray-50/90 p-1 shadow-md'
      : 'mx-auto flex max-w-[640px] items-center justify-between gap-1 rounded-[28px] border border-white/10 bg-[#0D0D0D]/95 p-1 shadow-2xl';

  return (
    <>
      {openCategories && (
        <div
          className={`fixed inset-x-0 bottom-16 z-[1006] mx-auto max-w-[640px] rounded-t-3xl border p-3 shadow-2xl backdrop-blur-xl md:hidden ${
            isLight ? 'bg-white/95 border-gray-200 text-gray-900' : 'bg-[#0B0B0B]/95 border-white/10 text-white'
          }`}
        >
          <div className="flex items-center justify-between pb-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#F4B63F]">Categories</p>
              <p className="text-xs">Select a category to explore</p>
            </div>
            <button
              type="button"
              onClick={() => setOpenCategories(false)}
              className="rounded-full border border-white/10 p-1 text-gray-400 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => selectCategory(category.id)}
                className={`rounded-2xl border px-3 py-2 text-left transition ${
                  isLight
                    ? 'border-gray-200 bg-gray-50 hover:bg-gray-100'
                    : 'border-white/10 bg-[#16110F] hover:border-[#F4B63F]/40'
                }`}
              >
                <p className="text-xs font-bold">{category.name}</p>
                <p className="text-[9px] text-[#888888]">{category.count} items</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* BOTTOM NAV BAR */}
      <div className="fixed inset-x-0 bottom-0 z-[1005] px-2 pb-2 pt-1 md:hidden pointer-events-auto">
        <div className={containerClass}>
          {navItems.map((item) => {
            const isActive =
              item.page === 'home'
                ? currentPage === 'home'
                : item.page === 'categories'
                ? openCategories || currentPage === 'products'
                : item.page === 'products'
                ? currentPage === 'products' || currentPage === 'product'
                : item.page === 'profile'
                ? currentPage === 'profile' || currentPage === 'login'
                : currentPage === item.page;

            // MUI 3 active pill indicator vs AntD active border vs Figma glowing glass
            let buttonActiveStyle = 'text-[#888888] hover:text-white';
            if (isActive) {
              if (navStyle === 'mui') {
                buttonActiveStyle = 'bg-[#F4B63F]/20 text-[#F4B63F] font-bold rounded-full shadow-sm';
              } else if (navStyle === 'antd') {
                buttonActiveStyle = 'border-b-2 border-[#F4B63F] text-[#F4B63F] font-bold rounded-none';
              } else if (navStyle === 'figma') {
                buttonActiveStyle = 'bg-gradient-to-r from-[#F4B63F]/30 to-[#F4B63F]/10 text-[#F4B63F] font-black rounded-full border border-[#F4B63F]/40 shadow-lg';
              } else {
                buttonActiveStyle = 'bg-[#F4B63F]/15 text-[#F4B63F] font-bold rounded-full';
              }
            }

            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  if (item.page === 'categories') {
                    openCategoryMenu();
                  } else if (item.page === 'profile') {
                    setOpenCategories(false);
                    setPage(user ? 'profile' : 'login');
                  } else {
                    handleNav(item.page);
                  }
                }}
                className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 px-2 py-1 transition-all ${buttonActiveStyle}`}
              >
                <item.Icon size={18} className="shrink-0" />
                <span className="text-[10px] font-semibold">{item.label}</span>

                {item.page === 'cart' && totalItems > 0 && (
                  <span className="absolute -top-1 right-2 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F4B63F] px-1 text-[9px] font-black text-black shadow-md">
                    {totalItems}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
