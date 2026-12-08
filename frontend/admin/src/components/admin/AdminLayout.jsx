import { NavLink, useNavigate, Outlet } from 'react-router-dom';
import { useMemo, useState } from 'react';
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

function AdminPageSearch({ visibleGroups, navigate, isLight }) {
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchResults = useMemo(() => visibleGroups
    .flatMap((group) => group.links.map((link) => ({ ...link, group: group.label })))
    .filter((link) => globalSearch.trim() && `${link.label} ${link.group}`.toLowerCase().includes(globalSearch.trim().toLowerCase()))
    .slice(0, 6), [globalSearch, visibleGroups]);

  return (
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
  );
}

export default function AdminLayout({ children }) {
  const { logout, user } = useAuth();
  const displayName = user?.name || 'Admin';
  const role = user?.role || 'admin';
  const username = user?.email?.split('@')[0] || 'admin';
  const navigate = useNavigate();
  const { unreadCount, markAllAsRead } = useNotificationStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme } = useThemeStore();
  const storefrontUrl = new URL('/', window.location.origin);
  if (import.meta.env.DEV) storefrontUrl.port = '3004';

  const isLight = theme === 'light';
  const visibleGroups = useMemo(() => navigationGroups.map((group) => ({
    ...group,
    links: group.links.filter(({ permission, anyPermission, allPermissions }) => (
      permission
        ? hasAdminPermission(role, permission)
        : allPermissions
          ? allPermissions.every((entry) => hasAdminPermission(role, entry))
          : !anyPermission || anyPermission.some((entry) => hasAdminPermission(role, entry))
    )),
  })).filter((group) => group.links.length > 0), [role]);

  return (
    <div data-theme={isLight ? 'light' : 'dark'} className={`admin-shell h-dvh min-h-0 overflow-hidden transition-colors duration-300 ${
      isLight 
        ? 'bg-[#f3f6fa] text-gray-900'
        : 'bg-[#101216] text-white'
    }`}>
      <div className="flex h-full min-h-0">
        {/* Desktop Sidebar */}
        <aside className={`sticky top-0 hidden h-full min-h-0 w-[222px] flex-shrink-0 flex-col border-r md:flex ${
          isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/5 bg-[#111820] text-white'
        }`}>
          <div className={`flex-shrink-0 border-b px-4 py-4 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" />
              <div>
                <p className={`font-display text-sm font-bold leading-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>Jhyaap</p>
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
                          ? isLight
                            ? 'border-amber-200 bg-amber-50 text-amber-900'
                            : 'border-white/10 bg-white/10 text-amber-200'
                            : isLight
                              ? 'border border-transparent text-slate-800 hover:bg-slate-100 hover:text-slate-950'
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

          <div className={`flex-shrink-0 border-t px-3 py-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
            <div className="mb-3 flex items-center gap-2.5 px-1">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold ${
                isLight ? 'border-slate-200 bg-slate-100 text-slate-900' : 'border-white/15 bg-white/5'
              }`}>{displayName.charAt(0)}</span>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-[10px] font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>{displayName}</p>
                <p className="truncate text-[9px] text-slate-500">{role.replace(/_/g, ' ')}</p>
              </div>
            </div>
            <button
              onClick={() => window.location.assign(storefrontUrl.toString())}
              title="View store"
              className={`group flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-[11px] transition-colors ${
                isLight ? 'text-slate-800 hover:bg-slate-100 hover:text-slate-950' : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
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
              className={`group flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-[11px] transition-colors ${
                isLight ? 'text-slate-900 hover:bg-slate-100' : 'text-red-400 hover:bg-red-500/10 hover:text-red-300'
              }`}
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
            <aside className={`fixed inset-y-0 left-0 z-50 flex h-dvh max-h-dvh w-80 max-w-[85vw] flex-shrink-0 flex-col overflow-hidden border-r md:hidden ${
              isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/10 bg-[#111820] text-white'
            }`}>
              <div className={`flex flex-shrink-0 items-center justify-between border-b p-3 ${
                isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-[#111820]'
              }`}>
                <div className="flex items-center gap-2">
                  <BrandLogo size="sm" />
                  <div>
                    <p className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>Admin</p>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Jhyaap Station</p>
                  </div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg border-none bg-transparent p-1 transition-colors ${
                    isLight ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-950' : 'text-gray-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className={`flex-shrink-0 border-b p-2 ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-[#0A0A0A]/50'
              }`}>
                <div className={`flex items-center gap-2 rounded-md border p-2 ${
                  isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-[#1a1d22]'
                }`}>
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-[#946919] text-xs font-semibold uppercase text-white">
                    {displayName.charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <p className={`truncate text-[11px] font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>{displayName}</p>
                    <p className="truncate text-[9px] text-gray-400">@{username}</p>
                    <span className={`mt-0.5 inline-flex items-center rounded-full border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${
                      isLight ? 'border-slate-200 bg-slate-100 text-slate-800' : 'border-[#FF4E2A]/30 bg-[#FF4E2A]/15 text-[#FF6B35]'
                    }`}>
                      {role}
                    </span>
                  </div>
                </div>
              </div>

              <nav aria-label="Admin navigation" className="admin-scroll-area min-h-0 flex-1 space-y-0.5 overflow-x-hidden overflow-y-auto overscroll-contain p-2 [touch-action:pan-y]">
                {visibleGroups.map((group) => (
                  <div key={group.label} className="mb-3">
                    <p className={`mb-1 px-2 text-[9px] font-bold uppercase tracking-[0.14em] ${isLight ? 'text-slate-600' : 'text-gray-500'}`}>{group.label}</p>
                    {group.links.map(({ to, label, icon: Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            isActive
                              ? isLight
                                ? 'border border-amber-200 bg-amber-50 text-amber-900'
                                : 'border border-white/10 bg-white/10 text-amber-200'
                              : isLight
                                ? 'border border-transparent text-slate-800 hover:border-slate-200 hover:bg-slate-100 hover:text-slate-950'
                                : 'text-gray-300 hover:bg-white/5 hover:text-white border border-transparent hover:border-white/10'
                          }`
                        }
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </NavLink>
                    ))}
                  </div>
                ))}
              </nav>

              <div className={`flex-shrink-0 space-y-0.5 border-t p-2 ${
                isLight ? 'border-gray-200 bg-gray-50/50' : 'border-white/10 bg-[#0A0A0A]/30'
              }`}>
                <button
                  onClick={() => {
                    window.location.assign(storefrontUrl.toString());
                  }}
                  className={`flex w-full items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-[11px] transition-colors ${
                    isLight 
                      ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 border-transparent hover:border-gray-300 hover:shadow-gray-200' 
                      : 'text-[#888888] hover:bg-white/5 hover:text-white border-transparent hover:border-white/10 hover:shadow-white/5'
                  }`}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>View store</span>
                </button>
                <button
                  onClick={() => {
                    logout();
                    navigate(ADMIN_LOGIN_PATH);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-[11px] transition-colors ${
                    isLight ? 'text-slate-900 hover:bg-slate-100' : 'text-red-400 hover:border-red-500/20 hover:bg-red-500/10 hover:text-red-400 hover:shadow-lg hover:shadow-red-500/10'
                  }`}
                >
                  <LogOut className="h-3.5 w-3.5" />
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
            <AdminPageSearch visibleGroups={visibleGroups} navigate={navigate} isLight={isLight} />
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

          <header className={`flex items-center justify-between border-b px-4 py-3 md:hidden ${
            isLight 
              ? 'border-gray-200 bg-white/95' 
              : 'border-white/10 bg-[#111820]'
          }`}>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className={`rounded-lg p-2.5 transition-colors border-none bg-transparent cursor-pointer ${
                  isLight ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900' : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#946919]">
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
                className={`relative rounded-md border p-2 transition-colors ${
                  isLight 
                    ? 'bg-gray-100 border-gray-200 hover:border-[#C9A84C]/50 hover:shadow-[#C9A84C]/20' 
                    : 'bg-[#1A1A1A]/80 border-white/10 hover:border-[#C9A84C]/50 hover:shadow-[#C9A84C]/20'
                }`}
                aria-label="View notifications"
              >
                <Bell className="h-4 w-4 text-[#946919]" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-semibold leading-4 text-white">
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
