import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { AuthProvider } from './contexts/AuthContext';
const AdminLogin = lazy(() => import('./components/admin/AdminLogin'));
import ProtectedRoute from './components/admin/ProtectedRoute';
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminInventoryPage = lazy(() => import('./pages/admin/AdminInventoryPage'));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage'));
const AdminProductFormPage = lazy(() => import('./pages/admin/AdminProductFormPage'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage'));
const AdminBannersPage = lazy(() => import('./pages/admin/AdminBannersPage'));
const AdminProfessionalsPage = lazy(() => import('./pages/admin/AdminProfessionalsPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminTrendingPage = lazy(() => import('./pages/admin/AdminTrendingPage'));
const AdminFlashSalePage = lazy(() => import('./pages/admin/AdminFlashSalePage'));
const AdminCouponsPage = lazy(() => import('./pages/admin/AdminCouponsPage'));
const AdminRevenuePage = lazy(() => import('./pages/admin/AdminRevenuePage'));
const AdminRidersPage = lazy(() => import('./pages/admin/AdminRidersPage'));
const AdminPageBuilderPage = lazy(() => import('./pages/admin/AdminPageBuilderPage'));
const AdminOperationsPage = lazy(() => import('./pages/admin/AdminOperationsPage'));
const AdminCODWorkflowPage = lazy(() => import('./pages/admin/AdminCODWorkflowPage'));

import { ADMIN_LOGIN_PATH, ADMIN_BASE_PATH, adminPath } from './lib/adminRoutes';

import { useThemeStore } from './store/themeStore';
import { useCatalogStore } from './store/catalogStore';
// import { applyUiMode } from '../../../shared/ui-mode.js';
// import { installActionFeedbackViewport } from '../../../shared/actionFeedback.js';

function App() {
  const { theme } = useThemeStore();
  const location = useLocation();
  const isLight = theme === 'light';
  const guarded = (permission, page) => (
    <ProtectedRoute requiredPermission={permission}>{page}</ProtectedRoute>
  );

  useEffect(() => {
    // applyUiMode();
    // return installActionFeedbackViewport();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const pathname = location.pathname;
    if (pathname !== ADMIN_BASE_PATH && !pathname.startsWith(`${ADMIN_BASE_PATH}/`)) return;

    const route = pathname.slice(ADMIN_BASE_PATH.length).replace(/^\/+|\/+$/g, '');
    const section = route.split('/')[0] || '';
    const catalog = useCatalogStore.getState();

    if (['products', 'categories', 'trending', 'flash-sale', 'page-builder'].includes(section)) {
      void catalog.fetchProducts();
    }
    if (['products', 'categories'].includes(section)) {
      catalog.fetchCategories().catch((error) => {
        console.error('Admin category catalog could not be loaded:', error);
      });
    }
    if (['banners', 'page-builder'].includes(section)) void catalog.fetchBanners();
    if (['trending', 'flash-sale'].includes(section)) void catalog.fetchCampaigns();
  }, [location.pathname]);


  return (
    <AuthProvider>
      <div className={`min-h-screen ${isLight ? 'bg-gray-50' : 'bg-night-950'}`}>
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-gray-500">Loading...</div>}>
          <Routes>
          <Route path="/" element={<Navigate to={ADMIN_LOGIN_PATH} replace />} />
          
          <Route path={ADMIN_LOGIN_PATH} element={<AdminLogin />} />
          <Route path={ADMIN_BASE_PATH} element={<ProtectedRoute />}>
            <Route element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="operations" element={guarded('orders:read', <AdminOrdersPage />)} />
              <Route path="inventory" element={guarded('inventory:write', <AdminInventoryPage />)} />
              <Route path="suppliers" element={guarded('inventory:write', <AdminOperationsPage module="suppliers" />)} />
              <Route path="products" element={guarded('products:read', <AdminProductsPage />)} />
              <Route path="products/new" element={guarded('products:write', <AdminProductFormPage />)} />
              <Route path="products/:id/edit" element={guarded('products:write', <AdminProductFormPage />)} />
              <Route path="orders" element={guarded('orders:read', <AdminOrdersPage />)} />
              <Route path="trending" element={guarded('marketing:write', <AdminTrendingPage />)} />
              <Route path="flash-sale" element={guarded('marketing:write', <AdminFlashSalePage />)} />
              <Route path="riders" element={guarded('riders:write', <AdminRidersPage />)} />
              <Route path="delivery" element={<Navigate to={adminPath('orders')} replace />} />
              <Route path="revenue" element={guarded('reports:read', <AdminRevenuePage />)} />
              <Route path="sales-pos" element={guarded('orders:write', <AdminOperationsPage module="pos" />)} />
              <Route path="payments" element={guarded('payments:write', <AdminCODWorkflowPage />)} />
              <Route path="settlements" element={<ProtectedRoute requiredAnyPermission={['reports:read', 'finance:write']}><AdminOperationsPage module="settlements" /></ProtectedRoute>} />
              <Route path="expenses-dues" element={<ProtectedRoute requiredAnyPermission={['reports:read', 'finance:write']}><AdminOperationsPage module="expenses" /></ProtectedRoute>} />
              <Route path="categories" element={guarded('categories:write', <AdminCategoriesPage />)} />
              <Route path="banners" element={guarded('marketing:write', <AdminBannersPage />)} />
              <Route path="page-builder" element={guarded('marketing:write', <AdminPageBuilderPage />)} />
              <Route path="reviews-faqs" element={<Navigate to={adminPath('page-builder')} replace />} />
              <Route path="homepage-sections" element={<Navigate to={adminPath('page-builder')} replace />} />
              <Route path="announcement-banners" element={<Navigate to={adminPath('page-builder')} replace />} />
              <Route path="audit-log" element={<ProtectedRoute requiredAnyPermission={['settings:read', 'orders:read', 'finance:write']}><AdminOperationsPage module="audit" /></ProtectedRoute>} />
              <Route path="coupons" element={guarded('marketing:write', <AdminCouponsPage />)} />
              <Route path="professionals" element={guarded('*', <AdminProfessionalsPage />)} />
              <Route path="users" element={guarded('customers:read', <AdminUsersPage />)} />
              <Route
                path="settings"
                element={(
                  <ProtectedRoute requiredAnyPermission={['settings:read', 'payments:write']}>
                    <AdminSettingsPage />
                  </ProtectedRoute>
                )}
              />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to={ADMIN_LOGIN_PATH} replace />} />
          </Routes>
        </Suspense>
      </div>
    </AuthProvider>
  );
}

export default App;
