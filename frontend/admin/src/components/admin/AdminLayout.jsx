import { NavLink, useNavigate, Outlet } from 'react-router-dom';
import { useState } from 'react';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Tags,
  PanelsTopLeft,
  LogOut,
  ArrowLeft,
  Shield,
  BarChart3,
  Users,
  Settings,
  Briefcase,
  Bell,
  Flame,
  Zap,
  Percent,
  Bike,
  Truck,
  Menu,
  X,
  Sun,
  Moon,
  Search,
  ChevronDown,
  ReceiptText,
  ClipboardList,
  CircleDollarSign,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ADMIN_BASE_PATH, ADMIN_LOGIN_PATH, adminPath } from '@/lib/adminRoutes';
import BrandLogo from '@/components/BrandLogo';
import { useNotificationStore } from '@/store/notificationStore';
import { useThemeStore } from '@/store/themeStore';
import { hasAdminPermission } from '@/lib/adminPermissions';

const navigationGroups = [
  {
    label: 'Workspace',
    links: [
      { to: ADMIN_BASE_PATH, label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: adminPath('operations'), label: 'Operations Board', icon: ClipboardList, permission: 'orders:read' },
    ],
  },
  {
    label: 'Commerce',
    links: [
      { to: adminPath('orders'), label: 'Orders', icon: ShoppingBag, permission: 'orders:read' },
      { to: adminPath('products'), label: 'Products', icon: Tags, permission: 'products:read' },
      { to: adminPath('inventory'), label: 'Inventory & stock', icon: Package, permission: 'inventory:write' },
      { to: adminPath('categories'), label: 'Categories', icon: Tags, permission: 'categories:write' },
      { to: adminPath('suppliers'), label: 'Suppliers & POs', icon: Package, permission: 'inventory:write' },
    ],
  },
  {
    label: 'Delivery',
    links: [
      { to: adminPath('delivery'), label: 'Delivery operations', icon: Truck, allPermissions: ['riders:read', 'orders:read', 'orders:write'] },
      { to: adminPath('riders'), label: 'Riders', icon: Bike, permission: 'riders:write' },
    ],
  },
  {
    label: 'Customers & marketing',
    links: [
      { to: adminPath('users'), label: 'Customers', icon: Users, permission: 'customers:read' },
      { to: adminPath('coupons'), label: 'Coupons & promotions', icon: Percent, permission: 'marketing:write' },
      { to: adminPath('trending'), label: 'Trending products', icon: Flame, permission: 'marketing:write' },
      { to: adminPath('flash-sale'), label: 'Flash deals', icon: Zap, permission: 'marketing:write' },
      { to: adminPath('reviews-faqs'), label: 'Reviews & FAQs', icon: ShoppingBag, permission: 'marketing:write' },
    ],
  },
  {
    label: 'Sales & finance',
    links: [
      { to: adminPath('sales-pos'), label: 'Sales / POS', icon: ReceiptText, permission: 'orders:write' },
      { to: adminPath('payments'), label: 'Payments & COD', icon: CircleDollarSign, permission: 'payments:write' },
      { to: adminPath('settlements'), label: 'Settlements', icon: BarChart3, anyPermission: ['reports:read', 'finance:write'] },
      { to: adminPath('expenses-dues'), label: 'Expenses & dues', icon: BarChart3, anyPermission: ['reports:read', 'finance:write'] },
      { to: adminPath('revenue'), label: 'Revenue & reports', icon: BarChart3, permission: 'reports:read' },
    ],
  },
  {
    label: 'Website & administration',
    links: [
      { to: adminPath('page-builder'), label: 'Website builder', icon: PanelsTopLeft, permission: 'marketing:write' },
      { to: adminPath('professionals'), label: 'Staff & roles', icon: Briefcase, permission: '*' },
      { to: adminPath('settings'), label: 'Settings', icon: Settings, anyPermission: ['settings:read', 'payments:write'] },
      { to: adminPath('audit-log'), label: 'Audit log', icon: ClipboardList, anyPermission: ['settings:read', 'orders:read', 'finance:write'] },
    ],
  },
];

export default function AdminLayout({ children }) {
  const { logout, user } = useAuth();
  const displayName = user?.name || 'Admin';
  const role = user?.role || 'admin';
  const username = user?.email?.split('@')[0] || 'admin';
  const navigate = useNavigate();
  const { unreadCount, markAllAsRead } = useNotificationStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const { theme } = useThemeStore();

  const isLight = theme === 'light';
  const visibleGroups = navigationGroups.map((group) => ({
    ...group,
    links: group.links.filter(({ permission, anyPermission, allPermissions }) => (
      permission
        ? hasAdminPermission(role, permission)
        : allPermissions
          ? allPermissions.every((entry) => hasAdminPermission(role, entry))
          : !anyPermission || anyPermission.some((entry) => hasAdminPermission(role, entry))
    )),
  })).filter((group) => group.links.length > 0);
  const searchResults = visibleGroups
    .flatMap((group) => group.links.map((link) => ({ ...link, group: group.label })))
    .filter((link) => globalSearch.trim() && `${link.label} ${link.group}`.toLowerCase().includes(globalSearch.trim().toLowerCase()))
    .slice(0, 6);

  return (
    <div data-theme={isLight ? 'light' : 'dark'} className={`admin-shell h-dvh min-h-0 overflow-hidden transition-colors duration-300 ${
      isLight 
        ? 'bg-[#f3f6fa] text-gray-900'
        : 'bg-[#101216] text-white'
    }`}>
      <div className="flex h-full min-h-0">
        {/* Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-full min-h-0 w-[222px] flex-shrink-0 flex-col border-r border-white/5 bg-[#111820] text-white md:flex">
          <div className="flex-shrink-0 border-b border-white/10 px-4 py-4">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" />
              <div>
                <p className="font-display text-sm font-bold leading-tight text-white">Jhyaap</p>
                <p className="text-[11px] font-medium leading-tight text-gray-400">Station</p>
              </div>
              <ChevronDown className="ml-auto h-3.5 w-3.5 -rotate-90 text-gray-500" />
            </div>
          </div>

          <nav aria-label="Admin navigation" className="admin-scroll-area min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-3">
            {visibleGroups.map((group) => (
              <div key={group.label}>
                <p className="mb-1 px-2.5 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-500">{group.label}</p>
                <div className="space-y-0.5">
                  {group.links.map(({ to, label, icon: Icon, end }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={end}
                      title={label}
                      className={({ isActive }) =>
                        `group flex min-h-8 items-center justify-start gap-2.5 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors relative overflow-hidden ${
                          isActive
                            ? 'bg-[#ff4e1f] text-white shadow-sm'
                            : 'text-slate-300 border border-transparent hover:bg-white/[0.06] hover:text-white'
                        }`
                      }
                    >
                      <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                      <span className="relative z-10">{label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <div className="flex-shrink-0 border-t border-white/10 px-3 py-3">
            <div className="mb-3 flex items-center gap-2.5 px-1">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-xs font-bold">{displayName.charAt(0)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-semibold text-white">{displayName}</p>
                <p className="truncate text-[9px] text-slate-500">{role.replace(/_/g, ' ')}</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/')}
              title="View store"
              className="group flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-[11px] text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>View store</span>
            </button>
            <button
              onClick={() => {
                logout();
                navigate(ADMIN_LOGIN_PATH);
              }}
              title="Log out"
              className="group flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-[11px] text-red-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Sidebar */}
        {mobileMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="fixed inset-y-0 left-0 z-50 flex h-dvh max-h-dvh w-80 max-w-[85vw] flex-shrink-0 animate-slide-in-right flex-col overflow-hidden border-r border-white/10 bg-gradient-to-b from-[#0D0D0D] to-[#080808] text-white shadow-2xl shadow-[#FF4E2A]/10 backdrop-blur-2xl md:hidden">
              <div className="relative flex flex-shrink-0 items-center justify-between overflow-hidden border-b border-white/10 bg-gradient-to-r from-[#FF4E2A]/20 via-[#FF4E2A]/10 to-transparent p-3">
                <div className="absolute inset-0 bg-gradient-to-r from-[#FF4E2A]/5 to-transparent animate-shimmer bg-[length:200%_100%]" />
                <div className="relative flex items-center gap-2">
                  <div className="relative">
                    <BrandLogo size="sm" className="animate-float" />
                    <div className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-[#0D0D0D] bg-green-500 animate-pulse shadow-lg shadow-green-500/50" />
                  </div>
                  <div>
                    <p className="bg-gradient-to-r from-white to-white/80 bg-clip-text font-display text-sm font-bold tracking-tight text-transparent">Admin Panel</p>
                    <p className="text-[9px] font-medium tracking-wide text-[#FF6B35]">Jhyaap Station</p>
                  </div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border-none bg-transparent p-1 text-gray-300 transition-colors hover:bg-white/5 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="relative flex-shrink-0 overflow-hidden border-b border-white/10 bg-[#0A0A0A]/50 p-2">
                <div className="absolute inset-0 bg-gradient-to-r from-[#FF4E2A]/5 to-transparent opacity-0 transition-opacity duration-500 hover:opacity-100" />
                <div className="relative flex items-center gap-2 rounded-lg border border-white/10 bg-gradient-to-br from-[#1A1A1A]/80 to-[#0F0F0F]/80 p-2 shadow-xl shadow-[#FF4E2A]/10 backdrop-blur-sm">
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#FF4E2A] to-[#DB381C] text-xs font-bold uppercase text-white shadow-lg shadow-[#FF4E2A]/30">
                    {displayName.charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-white">{displayName}</p>
                    <p className="truncate text-[9px] text-gray-400">@{username}</p>
                    <span className="mt-0.5 inline-flex items-center rounded-full border border-[#FF4E2A]/30 bg-[#FF4E2A]/15 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[#FF6B35]">
                      {role}
                    </span>
                  </div>
                </div>
              </div>

              <nav aria-label="Admin navigation" className="admin-scroll-area min-h-0 flex-1 space-y-0.5 overflow-x-hidden overflow-y-auto overscroll-contain p-2 [touch-action:pan-y]">
                {visibleGroups.map((group) => (
                  <div key={group.label} className="mb-3">
                    <p className="mb-1 px-2 text-[9px] font-bold uppercase tracking-[0.14em] text-gray-500">{group.label}</p>
                    {group.links.map(({ to, label, icon: Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          `group flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-medium transition-all duration-300 relative overflow-hidden ${
                            isActive
                              ? 'bg-[#FF4E2A]/15 text-[#FF6B35] border border-[#FF4E2A]/30'
                              : 'text-gray-300 hover:bg-white/5 hover:text-white border border-transparent hover:border-white/10'
                          }`
                        }
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-[#FF4E2A]/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                        <Icon className="h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 relative z-10" />
                        <span className="relative z-10">{label}</span>
                      </NavLink>
                    ))}
                  </div>
                ))}
              </nav>

              <div className={`relative flex-shrink-0 space-y-0.5 overflow-hidden border-t p-2 ${
                isLight ? 'border-gray-200 bg-gray-50/50' : 'border-white/10 bg-[#0A0A0A]/30'
              }`}>
                <div className="absolute inset-0 bg-gradient-to-t from-[#C9A84C]/5 to-transparent" />
                <button
                  onClick={() => {
                    navigate('/');
                    setMobileMenuOpen(false);
                  }}
                  className={`group relative flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] transition-all duration-300 border hover:shadow-lg ${
                    isLight 
                      ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 border-transparent hover:border-gray-300 hover:shadow-gray-200' 
                      : 'text-[#888888] hover:bg-white/5 hover:text-white border-transparent hover:border-white/10 hover:shadow-white/5'
                  }`}
                >
                  <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-1" />
                  <span>View store</span>
                </button>
                <button
                  onClick={() => {
                    logout();
                    navigate(ADMIN_LOGIN_PATH);
                    setMobileMenuOpen(false);
                  }}
                  className="group relative flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] text-red-400 hover:bg-red-500/10 hover:text-red-400 transition-all duration-300 border border-transparent hover:border-red-500/20 hover:shadow-lg hover:shadow-red-500/10"
                >
                  <LogOut className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90" />
                  <span>Log out</span>
                </button>
              </div>
            </aside>
          </>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className={`relative z-30 hidden h-[58px] items-center justify-between border-b px-4 md:flex xl:px-6 ${
            isLight 
              ? 'border-slate-200 bg-white'
              : 'border-white/10 bg-[#15171c]'
          }`}>
            <div className="relative w-full max-w-[420px]">
              <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isLight ? 'text-slate-400' : 'text-slate-500'}`} />
              <input
                type="search"
                value={globalSearch}
                onChange={(event) => { setGlobalSearch(event.target.value); setSearchOpen(true); }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSearchOpen(false);
                  if (event.key === 'Enter' && searchResults[0]) {
                    navigate(searchResults[0].to);
                    setGlobalSearch('');
                    setSearchOpen(false);
                  }
                }}
                placeholder="Search pages and admin tools..."
                aria-label="Search admin pages"
                className={`h-9 w-full rounded-md border pl-9 pr-3 text-xs outline-none transition focus:border-orange-400 ${
                  isLight ? 'border-slate-200 bg-slate-50 text-slate-800 placeholder:text-slate-400' : 'border-white/10 bg-white/5 text-white placeholder:text-slate-500'
                }`}
              />
              {searchOpen && globalSearch.trim() && (
                <div className={`absolute left-0 right-0 top-11 overflow-hidden rounded-lg border p-1 shadow-xl ${
                  isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-[#1a1d23]'
                }`}>
                  {searchResults.length ? searchResults.map((result) => {
                    const ResultIcon = result.icon;
                    return (
                      <button
                        key={result.to}
                        type="button"
                        onClick={() => { navigate(result.to); setGlobalSearch(''); setSearchOpen(false); }}
                        className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs ${isLight ? 'text-slate-700 hover:bg-slate-50' : 'text-slate-200 hover:bg-white/5'}`}
                      >
                        <ResultIcon className="h-3.5 w-3.5 text-orange-500" />
                        <span className="flex-1">{result.label}</span>
                        <span className="text-[10px] text-slate-400">{result.group}</span>
                      </button>
                    );
                  }) : <p className="px-3 py-2 text-xs text-slate-500">No admin pages found.</p>}
                </div>
              )}
            </div>
            <div className="ml-4 flex shrink-0 items-center gap-3">
              <button
                onClick={() => useThemeStore.getState().setTheme(isLight ? 'dark' : 'light')}
                className={`rounded-md p-2 transition ${isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-300 hover:bg-white/5'}`}
                aria-label="Toggle theme"
              >
                {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
              <button
                onClick={() => { navigate(adminPath('orders')); markAllAsRead(); }}
                className={`relative rounded-md p-2 transition ${isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-300 hover:bg-white/5'}`}
                aria-label="View notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-red-500 px-1 text-[8px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              <div className={`h-7 w-px ${isLight ? 'bg-slate-200' : 'bg-white/10'}`} />
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">{displayName.charAt(0)}</span>
                <div className="hidden min-w-0 lg:block">
                  <p className={`max-w-32 truncate text-[11px] font-semibold ${isLight ? 'text-slate-800' : 'text-white'}`}>{displayName}</p>
                  <p className="text-[9px] text-slate-500">{role.replace(/_/g, ' ')}</p>
                </div>
                <ChevronDown className="h-3 w-3 text-slate-400" />
              </div>
            </div>
          </header>

          <header className={`flex items-center justify-between border-b backdrop-blur-2xl px-4 py-3 md:hidden relative overflow-hidden ${
            isLight 
              ? 'border-gray-200 bg-white/95' 
              : 'border-white/10 bg-gradient-to-r from-[#0D0D0D]/95 to-[#0A0A0A]/95'
          }`}>
            <div className="absolute inset-0 bg-gradient-to-r from-[#C9A84C]/5 to-transparent" />
            <div className="relative flex items-center gap-3">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className={`rounded-lg p-2.5 transition-colors border-none bg-transparent cursor-pointer ${
                  isLight ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900' : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-[#C9A84C] to-[#A68B3D] flex items-center justify-center shadow-lg shadow-[#C9A84C]/30 animate-glow">
                  <Shield className="h-3.5 w-3.5 text-white" />
                </div>
                <div>
                  <p className={`font-display font-bold text-sm ${isLight ? 'text-gray-900' : 'text-white'}`}>Admin</p>
                  <p className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{displayName}</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {/* Theme Toggle Switch */}
              <button
                onClick={() => useThemeStore.getState().setTheme(isLight ? 'dark' : 'light')}
                className={`shrink-0 relative w-12 h-6 rounded-full p-1 transition-all duration-300 ${
                  isLight 
                    ? 'bg-gray-200' 
                    : 'bg-[#C9A84C]'
                }`}
                aria-label="Toggle theme"
              >
                <div className={`absolute top-1 w-4 h-4 rounded-full transition-all duration-300 ${
                  isLight 
                    ? 'left-1 bg-white shadow-md' 
                    : 'left-7 bg-black shadow-md'
                }`} />
                <Sun className={`absolute left-1.5 top-1 w-3 h-3 transition-opacity duration-300 ${isLight ? 'opacity-100 text-gray-600' : 'opacity-0'}`} />
                <Moon className={`absolute right-1.5 top-1 w-3 h-3 transition-opacity duration-300 ${!isLight ? 'opacity-100 text-white' : 'opacity-0'}`} />
              </button>
              <button
                onClick={() => {
                  navigate(adminPath('orders'));
                  markAllAsRead();
                }}
                className={`relative rounded-xl backdrop-blur-sm p-2 border transition-all hover:shadow-lg ${
                  isLight 
                    ? 'bg-gray-100 border-gray-200 hover:border-[#C9A84C]/50 hover:shadow-[#C9A84C]/20' 
                    : 'bg-[#1A1A1A]/80 border-white/10 hover:border-[#C9A84C]/50 hover:shadow-[#C9A84C]/20'
                }`}
                aria-label="View notifications"
              >
                <Bell className="h-4 w-4 text-[#C9A84C] animate-swing" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-[4px] rounded-full bg-gradient-to-r from-[#C9A84C] to-[#A68B3D] text-black text-[9px] font-bold leading-[16px] text-center animate-pulse shadow-lg shadow-[#C9A84C]/50">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </header>
          <main className={`admin-scroll-area relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain p-3 md:p-5 lg:p-6 ${isLight ? 'bg-[#f3f6fa]' : 'bg-[#101216]'}`}><Outlet /></main>
        </div>
      </div>
    </div>
  );
}
