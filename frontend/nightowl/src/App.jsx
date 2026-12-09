import { lazy, Suspense, useEffect, useRef } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import AgeConsentGate from './components/AgeConsentGate';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
const HomePage = lazy(() => import('./pages/HomePage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderTrackingPage = lazy(() => import('./pages/OrderTrackingPage'));
const CustomerDashboardPage = lazy(() => import('./pages/CustomerDashboardPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const FaqPage = lazy(() => import('./pages/FaqPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage'));
import { useAppStore } from './store/appStore';
import AiChatbot from './components/AiChatbot';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import BottomNav from './components/BottomNav';
import { useGlobalRiderTracking } from './hooks/useGlobalRiderTracking';
import { useThemeStore } from './store/themeStore';
import { applyUiMode } from '../../../shared/ui-mode.js';
import { installActionFeedbackViewport } from '../../../shared/actionFeedback.js';

function GlobalRiderTrackingBridge() {
  useGlobalRiderTracking();
  return null;
}

function StoreNavigationBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentPage, selectedProductId, setPage, setSelectedProduct } = useAppStore();
  const initialRouteHandled = useRef(false);
  const pendingInitialRoute = useRef(null);
  const previousLocation = useRef(location.pathname);
  const previousPage = useRef({ currentPage, selectedProductId });

  useEffect(() => {
    const routes = {
      home: '/',
      products: '/products',
      product: selectedProductId ? `/products/${selectedProductId}` : '/products',
      cart: '/checkout',
      checkout: '/checkout',
      'order-tracking': '/order-tracking',
      profile: '/profile',
      login: '/login',
      search: '/products',
      categories: '/products',
      orders: '/profile',
      about: '/about',
      faqs: '/faqs',
      contact: '/contact',
      reviews: '/reviews',
    };

    const resolvePage = (pathname) => {
      const productMatch = pathname.match(/^\/products\/([^/]+)$/);
      if (productMatch) return { page: 'product', productId: productMatch[1] };

      const pages = {
        '/': 'home',
        '/products': 'products',
        '/cart': 'checkout',
        '/checkout': 'checkout',
        '/order-tracking': 'order-tracking',
        '/profile': 'profile',
        '/login': 'login',
        '/about': 'about',
        '/faqs': 'faqs',
        '/contact': 'contact',
        '/reviews': 'reviews',
      };
      return pages[pathname] ? { page: pages[pathname] } : null;
    };

    const locationChanged = previousLocation.current !== location.pathname;
    const pageChanged = previousPage.current.currentPage !== currentPage
      || previousPage.current.selectedProductId !== selectedProductId;
    previousLocation.current = location.pathname;
    previousPage.current = { currentPage, selectedProductId };

    if (!initialRouteHandled.current) {
      initialRouteHandled.current = true;
      const initialRoute = resolvePage(location.pathname);
      if (initialRoute) {
        const canonicalPath = initialRoute.productId ? location.pathname : routes[initialRoute.page];
        pendingInitialRoute.current = {
          ...initialRoute,
          path: canonicalPath || location.pathname,
        };
        setPage(initialRoute.page);
        if (initialRoute.productId) setSelectedProduct(initialRoute.productId);
        if (canonicalPath && location.pathname !== canonicalPath) {
          navigate(canonicalPath, { replace: true });
        }
        return;
      }
    }

    if (pendingInitialRoute.current) {
      const pendingRoute = pendingInitialRoute.current;
      if (location.pathname !== pendingRoute.path) {
        navigate(pendingRoute.path, { replace: true });
        return;
      }
      if (
        currentPage !== pendingRoute.page
        || (pendingRoute.productId && selectedProductId !== pendingRoute.productId)
      ) {
        setPage(pendingRoute.page);
        if (pendingRoute.productId) setSelectedProduct(pendingRoute.productId);
        return;
      }
      pendingInitialRoute.current = null;
    } else if (locationChanged && !pageChanged) {
      const nextRoute = resolvePage(location.pathname);
      if (nextRoute) {
        setPage(nextRoute.page);
        if (nextRoute.productId) setSelectedProduct(nextRoute.productId);
        return;
      }
    }

    const nextPath = routes[currentPage];
    if (location.pathname !== nextPath) {
      navigate(nextPath);
    }
  }, [currentPage, location.pathname, navigate, selectedProductId, setPage, setSelectedProduct]);

  return null;
}

function StoreShell({ children }) {
  const showFooter = useCatalogStore((state) => state.pageBuilder?.footer?.visible !== false);
  const currentPage = useAppStore((state) => state.currentPage);
  const { pathname } = useLocation();
  const hideStoreNavigation = ['profile', 'order-tracking', 'cart', 'checkout', 'login'].includes(currentPage)
    || ['/profile', '/order-tracking', '/cart', '/checkout', '/login'].includes(pathname);

  return (
    <>
      <Navbar />
      <AiChatbot />
      <PWAInstallPrompt />
      {!hideStoreNavigation && <BottomNav />}
      <main className={`flex-1 w-full ${hideStoreNavigation ? '' : 'pb-[80px] md:pb-0'}`}>{children}</main>
      {showFooter && !hideStoreNavigation && <Footer />}
    </>
  );
}

import { useCatalogStore } from './store/catalogStore';
import { useAuthStore } from './store/authStore';
import { useCartStore } from './store/cartStore';
import { useCustomerStore } from './store/customerStore';
import { useLoyaltyStore } from './store/loyaltyStore';

function App() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const fetchProducts = useCatalogStore((s) => s.fetchProducts);
  const fetchBanners = useCatalogStore((s) => s.fetchBanners);
  const fetchCategories = useCatalogStore((s) => s.fetchCategories);
  const fetchCampaigns = useCatalogStore((s) => s.fetchCampaigns);
  const fetchPageBuilder = useCatalogStore((s) => s.fetchPageBuilder);
  const userId = useAuthStore((s) => s.user?.id);
  const hydrateCart = useCartStore((s) => s.hydrateFromSupabase);
  const resetCart = useCartStore((s) => s.resetForLogout);
  const hydrateCustomer = useCustomerStore((s) => s.hydrateFromSupabase);
  const resetCustomer = useCustomerStore((s) => s.resetForLogout);
  const hydrateLoyalty = useLoyaltyStore((s) => s.hydrateFromSupabase);
  const resetLoyalty = useLoyaltyStore((s) => s.resetForLogout);

  useEffect(() => {
    applyUiMode();
    return installActionFeedbackViewport();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const handleExpiredSession = () => {
      useAuthStore.getState().logout(true);
      useAppStore.getState().setPage('login');
    };
    window.addEventListener('jhyaap:customer-auth-expired', handleExpiredSession);
    return () => window.removeEventListener('jhyaap:customer-auth-expired', handleExpiredSession);
  }, []);

  useEffect(() => {
    let lastRefreshAt = 0;
    const refreshCatalog = (background = false) => {
      if (background && document.visibilityState !== 'visible') return;

      const now = Date.now();
      if (background && now - lastRefreshAt < 5_000) return;
      lastRefreshAt = now;

      void fetchProducts(background ? { background: true } : undefined);
      void fetchBanners();
      void fetchCategories();
      void fetchCampaigns();
      void fetchPageBuilder();
    };
    const refreshWhenVisible = () => refreshCatalog(true);

    refreshCatalog();
    const refreshInterval = window.setInterval(() => refreshCatalog(true), 15_000);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      window.clearInterval(refreshInterval);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [fetchProducts, fetchBanners, fetchCategories, fetchCampaigns, fetchPageBuilder]);

  useEffect(() => {
    if (userId) {
      hydrateCart();
      hydrateCustomer();
      hydrateLoyalty(userId);
    } else {
      resetCart();
      resetCustomer();
      resetLoyalty();
    }
  }, [userId, hydrateCart, hydrateCustomer, hydrateLoyalty, resetCart, resetCustomer, resetLoyalty]);

  return (
    <AuthProvider>
      <div className={`customer-store min-h-screen ${isLight ? 'bg-[#f5f4f0]' : 'bg-night-950'}`}>
        <GlobalRiderTrackingBridge />
        <AgeConsentGate />
        <StoreNavigationBridge />


        <StoreShell>
          <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-sm text-gray-500">Loading...</div>}>
            <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/products/:id" element={<ProductDetailPage />} />
            <Route path="/cart" element={<CheckoutPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/order-tracking" element={<OrderTrackingPage />} />
            <Route path="/profile" element={<CustomerDashboardPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/faqs" element={<FaqPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/reviews" element={<ReviewsPage />} />
            </Routes>
          </Suspense>
        </StoreShell>
      </div>
    </AuthProvider>
  );
}

export default App;
